import { randomUUID } from 'node:crypto'
import { deriveSessionKey, decrypt, encrypt } from './crypto.js'

let WebSocketImpl = null
async function getWebSocket() {
  if (!WebSocketImpl) {
    const mod = await import('ws')
    WebSocketImpl = mod.default ?? mod.WebSocket ?? mod
  }
  return WebSocketImpl
}

function nextDelay(min, max, attempt) {
  const base = Math.min(max, min * 2 ** Math.min(attempt, 10))
  return Math.round(base * (0.5 + Math.random() * 0.5))
}

export class RelayTransport {
  constructor({ config, identity, device, log, onRpc, onEvent }) {
    this.config = config
    this.identity = identity
    this.device = device
    this.log = log
    this.onRpc = onRpc
    this.onEvent = onEvent
    this.ws = null
    this.stopped = false
    this.attempt = 0
    this.timer = null
    this.heartbeat = null
    this.sessionKey = null
    this.connectionId = null
    this.sendCounter = 0
    this.recvCounter = 0
    this.pending = new Map()
  }

  start() {
    this.stopped = false
    this.attempt = 0
    this._open()
  }

  stop() {
    this.stopped = true
    clearTimeout(this.timer)
    clearInterval(this.heartbeat)
    for (const p of this.pending.values()) clearTimeout(p.timer)
    this.pending.clear()
    this.ws?.close()
    this.ws = null
    this.sessionKey = null
  }

  async _open() {
    if (this.stopped) return
    const WebSocket = await getWebSocket()
    const url = new URL(this.config.relayPath, this.config.serverUrl)
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
    const token = this.device?.tokens?.accessToken
    if (token) url.searchParams.set('access_token', token)

    const ws = new WebSocket(url.toString(), {
      headers: token ? { authorization: `Bearer ${token}` } : {},
      handshakeTimeout: 15000,
    })
    this.ws = ws

    ws.on('open', () => {
      this.attempt = 0
      this._send({
        v: 1,
        id: randomUUID(),
        type: 'hello',
        timestamp: Date.now(),
        payload: {
          role: 'host',
          deviceId: this.device.deviceId,
          identityKey: this.identity.publicKey,
          protocols: [1],
          capabilities: ['transport.relay', 'rpc.v1', 'event.v1'],
          clientVersion: '0.1.0',
        },
      })
      clearInterval(this.heartbeat)
      this.heartbeat = setInterval(() => this._send({ v: 1, id: randomUUID(), type: 'ping', timestamp: Date.now(), payload: {} }), this.config.heartbeatMs)
      this.log?.info?.('relay connected')
    })

    ws.on('message', (raw) => {
      let frame
      try {
        frame = JSON.parse(raw.toString())
      } catch {
        return
      }
      this._onFrame(frame)
    })

    ws.on('close', () => this._scheduleReconnect('closed'))
    ws.on('error', (err) => {
      this.log?.warn?.('relay error: %s', err.message)
    })
  }

  _scheduleReconnect(reason) {
    clearInterval(this.heartbeat)
    this.ws = null
    this.sessionKey = null
    if (this.stopped) return
    const delay = nextDelay(this.config.reconnectMinMs, this.config.reconnectMaxMs, this.attempt++)
    this.log?.warn?.('relay %s, reconnect in %dms', reason, delay)
    this.timer = setTimeout(() => this._open(), delay)
  }

  _send(frame) {
    if (this.ws?.readyState !== 1) return false
    this.ws.send(JSON.stringify(frame))
    return true
  }

  send(type, payload) {
    return this._send({ v: 1, id: randomUUID(), type, timestamp: Date.now(), payload })
  }

  sendSecure(type, payload) {
    if (!this.sessionKey) return false
    const counter = ++this.sendCounter
    const body = JSON.stringify({ type, payload, counter })
    const sealed = encrypt(this.sessionKey, counter, body, this.connectionId)
    return this.send('data', {
      connectionId: this.connectionId,
      counter,
      sealed,
      kind: type === 'prompt' ? 'prompt' : 'event',
    })
  }

  async rpc(method, params, timeoutMs = 15000) {
    const id = randomUUID()
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`RPC timeout: ${method}`))
      }, timeoutMs)
      this.pending.set(id, { resolve, reject, timer })
      if (!this.sendSecure('rpc.request', { method, params, requestId: id })) {
        clearTimeout(timer)
        this.pending.delete(id)
        reject(new Error('relay not connected'))
      }
    })
  }

  _resolveRpc(id, result, error) {
    const p = this.pending.get(id)
    if (!p) return
    clearTimeout(p.timer)
    this.pending.delete(id)
    if (error) p.reject(new Error(`${error.code || 'RPC_ERROR'}: ${error.message || 'unknown'}`))
    else p.resolve(result)
  }

  _onFrame(frame) {
    if (!frame || frame.v !== 1 || typeof frame.type !== 'string') return
    const p = frame.payload || {}

    switch (frame.type) {
      case 'hello.ack':
        this.connectionId = p.connectionId
        break
      case 'connect.incoming': {
        if (!p.peerIdentityKey || !p.connectionId) return
        try {
          this.sessionKey = deriveSessionKey(this.identity.privateKeyPem, p.peerIdentityKey, p.connectionId)
          this.connectionId = p.connectionId
          this.sendCounter = 0
          this.recvCounter = 0
          this.send('connect.accepted', { connectionId: p.connectionId, grantId: p.grantId })
          this.onEvent?.('connected', { connectionId: p.connectionId })
        } catch (err) {
          this.log?.error?.('secure channel failed: %s', err.message)
        }
        break
      }
      case 'data': {
        if (!this.sessionKey || p.connectionId !== this.connectionId) return
        const counter = Number(p.counter)
        if (!Number.isSafeInteger(counter) || counter <= this.recvCounter) return
        this.recvCounter = counter
        try {
          const plain = decrypt(this.sessionKey, counter, p.sealed, this.connectionId)
          const msg = JSON.parse(plain)
          this._dispatch(msg)
        } catch (err) {
          this.log?.warn?.('dropped invalid frame: %s', err.message)
        }
        break
      }
      case 'rpc.response':
        this._resolveRpc(frame.id, p.result, null)
        break
      case 'rpc.error':
        this._resolveRpc(frame.id, null, p)
        break
      case 'error':
        if (p.retryable === false) this.stop()
        else this._scheduleReconnect(p.message || 'server error')
        break
      case 'host.query': {
        const { requestId, method, params } = p
        Promise.resolve(this.onRpc?.(method, params || {}))
          .then((result) => this.send('query.response', { requestId, result: result ?? null }))
          .catch((err) => this.send('query.response', { requestId, error: { code: err.code || 'RPC_FAILED', message: err.message } }))
        break
      }
      case 'pong':
        break
      default:
        break
    }
  }

  _dispatch(msg) {
    const { type, payload, requestId } = msg
    if (type === 'rpc.request') {
      Promise.resolve(this.onRpc?.(payload?.method, payload?.params || {}, requestId))
        .then((result) => this.sendSecure('rpc.response', { requestId, result }))
        .catch((err) => this.sendSecure('rpc.error', { requestId, code: err.code || 'RPC_FAILED', message: err.message }))
      return
    }
    if (type === 'rpc.response') {
      this._resolveRpc(requestId, payload?.result, null)
      return
    }
    if (type === 'rpc.error') {
      this._resolveRpc(requestId, null, payload)
      return
    }
    this.onEvent?.(type, payload || {})
  }
}
