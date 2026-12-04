import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { fingerprint, generateIdentity } from './crypto.js'

export function stateDir() {
  return path.join(homedir(), '.dsh', 'phone-link')
}

export async function ensureState() {
  const dir = stateDir()
  await mkdir(dir, { recursive: true, mode: 0o700 })
  const file = path.join(dir, 'state.json')
  let state = {}
  try {
    state = JSON.parse(await readFile(file, 'utf8'))
  } catch {
    state = {}
  }
  if (!state.deviceId) state.deviceId = randomUUID()
  if (!state.identity) {
    state.identity = generateIdentity()
    state.identity.fingerprint = fingerprint(state.identity.publicKey)
  }
  await saveState(state)
  return state
}

export async function saveState(state) {
  const file = path.join(stateDir(), 'state.json')
  await writeFile(file, JSON.stringify(state, null, 2), { mode: 0o600, encoding: 'utf8' })
}

function api(config, p) {
  return new URL(p, config.serverUrl).toString()
}

export async function createPairing(config, state) {
  const res = await fetch(api(config, '/api/v1/pairing/sessions'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      v: 1,
      device: {
        deviceId: state.deviceId,
        name: config.deviceName || 'DSH desktop',
        role: 'host',
        platform: 'desktop',
        identityKey: state.identity.publicKey,
        clientVersion: '0.1.0',
      },
    }),
  })
  if (!res.ok) throw new Error(`create pairing failed: HTTP ${res.status}`)
  return res.json()
}

export async function confirmPairing(config, sessionId, code) {
  const clean = String(code || '').replace(/\D/g, '')
  if (clean.length !== 8) throw new Error('验证码必须是 8 位数字')
  const res = await fetch(api(config, `/api/v1/pairing/sessions/${encodeURIComponent(sessionId)}/host/confirm`), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ v: 1, verificationCode: clean }),
  })
  if (!res.ok) throw new Error(`confirm failed: HTTP ${res.status}`)
  return res.json()
}

export async function pairPage(session, config) {
  const qr = session.qrUrl || session.ticketUrl || `https://${new URL(config.serverUrl).host}/pair#v1.${session.ticket}`
  const { default: QRCode } = await import('qrcode')
  const svg = await QRCode.toString(qr, { type: 'svg', width: 240, margin: 1 })
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>dsh-phone-link 配对</title>
<style>
body{font-family:system-ui,sans-serif;max-width:520px;margin:40px auto;padding:0 20px;color:#222}
code{background:#f2f2f2;padding:2px 6px;border-radius:4px}
.qr{border:1px solid #ddd;padding:12px;border-radius:8px;display:inline-block}
input{font-size:20px;letter-spacing:4px;padding:8px;width:220px}
button{padding:9px 18px;font-size:15px;cursor:pointer}
.msg{margin-top:14px;color:#b00;min-height:20px}
</style></head><body>
<h2>dsh-phone-link 配对</h2>
<p>用手机 App 扫描下方二维码，确认服务器域名与主机指纹后，在手机上领取验证码。</p>
<div class="qr">${svg}</div>
<p>服务器：<code>${escapeHtml(config.serverUrl)}</code></p>
<p>本机指纹：<code>${escapeHtml(session.host?.identityKey ? fingerprint(session.host.identityKey) : '未提供')}</code></p>
<h3>在电脑上输入手机显示的 8 位验证码</h3>
<form id="f"><input id="code" inputmode="numeric" maxlength="8" placeholder="00000000" autocomplete="off"><button type="submit">确认绑定</button></form>
<div class="msg" id="msg"></div>
<script>
document.getElementById('f').addEventListener('submit', async (e) => {
  e.preventDefault()
  const msg = document.getElementById('msg')
  msg.textContent = '提交中…'
  const res = await fetch(location.pathname + '/confirm', {
    method: 'POST', headers: {'content-type':'application/json'},
    body: JSON.stringify({sessionId: ${JSON.stringify(session.sessionId)}, code: document.getElementById('code').value})
  })
  const data = await res.json().catch(() => ({}))
  msg.textContent = data.ok ? '绑定成功，可以关闭此页面。' : (data.error || '绑定失败，请重新扫码。')
})
</script></body></html>`
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
}

export function registerRoutes(ctx, config, handlers) {
  const prefix = config.pairPath || '/phone-link/pair'
  ctx.inject({ webServer: {} }, (child) => {
    child.effect(() => child.webServer.register({
      kind: 'exact',
      path: prefix,
      handler: async (_req, res) => {
        res.setHeader('content-type', 'text/html; charset=utf-8')
        res.setHeader('cache-control', 'no-store')
        try {
          if (config.serverUrl.includes('example.com')) throw new Error('请先在插件配置中设置 serverUrl')
          const state = await ensureState()
          handlers.setState(state)
          const session = await createPairing(config, state)
          handlers.setSession(session)
          res.end(await pairPage(session, config))
        } catch (err) {
          res.statusCode = 500
          res.end(`<pre>${escapeHtml(err.message)}</pre>`)
        }
      },
    }))

    child.effect(() => child.webServer.register({
      kind: 'exact',
      path: `${prefix}/confirm`,
      handler: async (req, res) => {
        res.setHeader('content-type', 'application/json; charset=utf-8')
        res.setHeader('cache-control', 'no-store')
        try {
          const chunks = []
          for await (const c of req) chunks.push(c)
          const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
          const sessionId = body.sessionId || handlers.getSession()?.sessionId
          if (!sessionId) throw new Error('配对会话不存在，请重新打开配对页')
          const result = await confirmPairing(config, sessionId, body.code)
          handlers.onPaired(result)
          res.end(JSON.stringify({ ok: true }))
        } catch (err) {
          res.statusCode = 400
          res.end(JSON.stringify({ ok: false, error: err.message }))
        }
      },
    }))
  })
}
