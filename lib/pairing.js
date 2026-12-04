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

// ---- 旧版配对流程（保留兼容） ----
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

// ---- 新版连接流程：6 位码 + PC 人工确认 ----
export async function createConnectSession(config, state) {
  const res = await fetch(api(config, '/api/v1/connect/sessions'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      device: {
        deviceId: state.deviceId,
        name: config.deviceName || 'DSH desktop',
        identityKey: state.identity.publicKey,
        platform: 'desktop',
      },
    }),
  })
  if (!res.ok) throw new Error(`create connect session failed: HTTP ${res.status}`)
  return res.json()
}

export async function pollConnect(config, sessionId) {
  const res = await fetch(api(config, '/api/v1/connect/sessions/pending'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sessionId }),
  })
  if (!res.ok) throw new Error(`poll failed: HTTP ${res.status}`)
  return res.json()
}

export async function approveConnect(config, sessionId, action = 'approve') {
  const res = await fetch(api(config, '/api/v1/connect/sessions/approve'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sessionId, action }),
  })
  if (!res.ok) throw new Error(`approve failed: HTTP ${res.status}`)
  return res.json()
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
}

async function qrSvg(text, width = 220) {
  const { default: QRCode } = await import('qrcode')
  return QRCode.toString(text, { type: 'svg', width, margin: 1 })
}

export async function pairPage(session, config) {
  const qr = session.qrUrl || `https://${new URL(config.serverUrl).host}/pair#v1.${session.ticket}`
  const svg = await qrSvg(qr, 240)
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

export async function connectPage(session, config) {
  const svg = await qrSvg(session.qrUrl, 220)
  const seconds = Math.max(1, Math.round((session.expiresAt - Date.now()) / 1000))
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>远程助手 · 连接</title>
<style>
*{box-sizing:border-box}
body{font-family:system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;margin:0;background:#f7f8fa;color:#1f2329}
.wrap{max-width:560px;margin:0 auto;padding:28px 20px 60px}
h1{font-size:20px;margin:0 0 6px}
.sub{color:#646a73;font-size:13px;margin-bottom:24px}
.card{background:#fff;border:1px solid #e5e6eb;border-radius:12px;padding:20px;margin-bottom:16px}
.code{font-size:40px;letter-spacing:10px;font-weight:600;text-align:center;color:#1f2329;margin:8px 0 4px;font-variant-numeric:tabular-nums}
.timer{text-align:center;color:#8f959e;font-size:13px}
.qr{text-align:center;margin:14px 0}
.qr svg{border:1px solid #e5e6eb;border-radius:8px;padding:8px;background:#fff}
.row{display:flex;justify-content:space-between;font-size:13px;color:#646a73;margin-top:8px}
.badge{display:inline-block;padding:2px 8px;border-radius:10px;background:#e8f3ff;color:#1f6feb;font-size:12px}
.status{margin-top:14px;padding:12px;border-radius:8px;background:#f5f6f7;color:#646a73;font-size:14px;text-align:center}
.status.waiting{background:#fff8e6;color:#a06300}
.status.requested{background:#e8f3ff;color:#1f6feb}
.status.confirmed{background:#e8ffea;color:#1a7f37}
.btns{display:flex;gap:10px;margin-top:12px}
button{flex:1;padding:11px;border:0;border-radius:8px;font-size:14px;cursor:pointer}
.primary{background:#1f6feb;color:#fff}
.ghost{background:#f2f3f5;color:#1f2329}
.danger{background:#fef1f1;color:#c0392b}
.modal{position:fixed;inset:0;background:rgba(0,0,0,.45);display:none;align-items:center;justify-content:center;padding:20px}
.modal.on{display:flex}
.modal .box{background:#fff;border-radius:14px;padding:24px;max-width:400px;width:100%}
.modal h2{font-size:18px;margin:0 0 12px}
.modal p{font-size:14px;color:#646a73;line-height:1.7;word-break:break-all}
.fp{font-family:ui-monospace,monospace;background:#f5f6f7;padding:2px 6px;border-radius:4px;font-size:12px}
</style></head><body>
<div class="wrap">
<h1>远程助手 <span class="badge">连接设备</span></h1>
<div class="sub">用手机 App 扫描二维码，或输入下方 6 位连接码</div>
<div class="card">
<div class="code" id="code">${escapeHtml(session.code)}</div>
<div class="timer">有效期 <span id="timer">${seconds}</span> 秒 · 仅本次有效</div>
<div class="qr">${svg}</div>
<div class="row"><span>服务器</span><span>${escapeHtml(config.serverUrl)}</span></div>
<div class="row"><span>本机指纹</span><span class="fp">${escapeHtml(session.host?.identityKey ? fingerprint(session.host.identityKey).slice(0, 20) : '—')}</span></div>
</div>
<div class="card"><div class="status waiting" id="status" data-sid="${escapeHtml(session.sessionId)}">等待手机发起连接…</div><div id="action"></div></div>
<div class="sub" style="margin-top:18px">请在电脑上核实手机的显示名称与指纹后再同意。拒绝或超时会自动作废。</div>
</div>
<div class="modal" id="modal"><div class="box">
<h2>允许这台手机连接？</h2>
<p>设备名称：<b id="m-name"></b></p>
<p>手机指纹：<span class="fp" id="m-fp"></span></p>
<p style="color:#c0392b">同意后，该手机可查看会话列表、历史消息并发送消息。</p>
<div class="btns"><button class="ghost" id="m-reject">拒绝</button><button class="primary" id="m-approve">同意连接</button></div>
</div></div>
<script>
(function(){
var sid=${JSON.stringify(session.sessionId)};
var status=document.getElementById('status'), action=document.getElementById('action');
var modal=document.getElementById('modal'), decided=false;
function fmt(s){s=String(s||'');return s.length>18?s.slice(0,18)+'…':s}
async function decide(act){
  decided=true;
  var r=await fetch(location.pathname+'/approve',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({sessionId:sid,action:act})});
  var d=await r.json().catch(()=>({}));
  modal.classList.remove('on');
  if(d.ok){status.className='status '+(act==='approve'?'confirmed':'waiting');status.textContent=act==='approve'?'已连接，可以关闭此页面。':'已拒绝本次连接。';action.innerHTML='';}
  else{status.textContent=d.error||'操作失败';decided=false;}
}
document.getElementById('m-approve').onclick=function(){decide('approve')};
document.getElementById('m-reject').onclick=function(){decide('reject')};
async function poll(){
  try{
    var r=await fetch(location.pathname+'/pending',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({sessionId:sid})});
    var d=await r.json().catch(()=>({}));
    if(!d.ok){status.textContent=d.error||'会话已失效，请重新打开';return}
    if(d.status==='requested'){
      status.className='status requested';status.textContent='手机请求连接中，请在弹窗中确认';
      if(!decided){document.getElementById('m-name').textContent=d.request?.name||'未知设备';document.getElementById('m-fp').textContent=fmt(d.request?.identityKey);modal.classList.add('on')}
    }else if(d.status==='confirmed'){
      status.className='status confirmed';status.textContent='已连接，可以关闭此页面。';action.innerHTML='';
    }else if(d.status==='failed'){status.textContent='连接码已作废，请重新打开';}
  }catch(e){}
}
var n=${seconds};var t=setInterval(function(){n--;var el=document.getElementById('timer');if(el)el.textContent=Math.max(0,n);if(n<=0){clearInterval(t);status.textContent='连接码已过期，请重新打开';}},1000);
poll();setInterval(poll,1500);
})();
</script></body></html>`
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

    // 新版连接页：展示 6 位码 + 二维码 + 手机请求确认弹窗
    child.effect(() => child.webServer.register({
      kind: 'exact',
      path: '/phone-link/connect',
      handler: async (_req, res) => {
        res.setHeader('content-type', 'text/html; charset=utf-8')
        res.setHeader('cache-control', 'no-store')
        try {
          if (config.serverUrl.includes('example.com')) throw new Error('请先在插件配置中设置 serverUrl')
          const state = await ensureState()
          handlers.setState(state)
          const session = await createConnectSession(config, state)
          handlers.setSession(session)
          res.end(await connectPage(session, config))
        } catch (err) {
          res.statusCode = 500
          res.end(`<pre>${escapeHtml(err.message)}</pre>`)
        }
      },
    }))

    child.effect(() => child.webServer.register({
      kind: 'exact',
      path: '/phone-link/connect/pending',
      handler: async (req, res) => {
        res.setHeader('content-type', 'application/json; charset=utf-8')
        res.setHeader('cache-control', 'no-store')
        try {
          const chunks = []
          for await (const c of req) chunks.push(c)
          const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
          const data = await pollConnect(config, body.sessionId)
          res.end(JSON.stringify({ ok: true, status: data.status, request: data.request }))
        } catch (err) {
          res.end(JSON.stringify({ ok: false, error: err.message }))
        }
      },
    }))

    child.effect(() => child.webServer.register({
      kind: 'exact',
      path: '/phone-link/connect/approve',
      handler: async (req, res) => {
        res.setHeader('content-type', 'application/json; charset=utf-8')
        res.setHeader('cache-control', 'no-store')
        try {
          const chunks = []
          for await (const c of req) chunks.push(c)
          const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
          const sessionId = body.sessionId || handlers.getSession()?.sessionId
          if (!sessionId) throw new Error('会话不存在，请重新打开连接页')
          const result = await approveConnect(config, sessionId, body.action || 'approve')
          if (body.action !== 'reject') handlers.onPaired(result)
          res.end(JSON.stringify({ ok: true }))
        } catch (err) {
          res.end(JSON.stringify({ ok: false, error: err.message }))
        }
      },
    }))

    // 供浏览器半区取连接页地址（Desktop dsh-app 协议下用外部浏览器打开）
    child.effect(() => child.webServer.register({
      kind: 'exact',
      path: '/phone-link/launch',
      handler: async (_req, res) => {
        res.setHeader('content-type', 'application/json; charset=utf-8')
        res.setHeader('cache-control', 'no-store')
        const port = config.connectPagePort || ctx.webServer?.port || ctx.webServer?.options?.port || null
        const url = config.connectPageUrl || (port ? `http://127.0.0.1:${port}/phone-link/connect` : null)
        res.end(JSON.stringify({ ok: !!url, url }))
      },
    }))
  })
}
