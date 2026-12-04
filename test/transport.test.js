import test from 'node:test'
import assert from 'node:assert/strict'
import { generateIdentity } from '../lib/crypto.js'
import { RelayTransport } from '../lib/transport.js'

const config = {
  serverUrl: 'https://api.example.com',
  relayPath: '/ws/v1/connect',
  heartbeatMs: 30000,
  reconnectMinMs: 1000,
  reconnectMaxMs: 30000,
}

function makeTransport(overrides = {}) {
  const identity = generateIdentity()
  const events = []
  const transport = new RelayTransport({
    config,
    identity,
    device: { deviceId: 'device-1', tokens: { accessToken: 'x' } },
    log: {},
    onEvent: (type, payload) => events.push({ type, payload }),
    onRpc: async () => ({ ok: true }),
    ...overrides,
  })
  return { transport, events, identity }
}

test('transport exposes a stable public API', () => {
  const { transport } = makeTransport()
  for (const method of ['start', 'stop', 'send', 'sendSecure', 'rpc']) {
    assert.equal(typeof transport[method], 'function')
  }
  assert.equal(transport.sessionKey, null)
})

test('sendSecure is a no-op before the secure channel exists', () => {
  const { transport } = makeTransport()
  assert.equal(transport.sendSecure('event', { hello: 1 }), false)
})

test('frames without protocol version are ignored', () => {
  const { transport, events } = makeTransport()
  transport._onFrame({ type: 'event', payload: { a: 1 } })
  assert.equal(events.length, 0)
})

test('unreachable secure frames are dropped without throwing', () => {
  const { transport, events } = makeTransport()
  transport.connectionId = 'c1'
  transport._onFrame({
    v: 1,
    type: 'data',
    payload: { connectionId: 'c1', counter: 1, sealed: 'AAAA' },
  })
  assert.equal(events.length, 0)
})
