import { randomUUID } from 'node:crypto'

async function makeUserMessage(text) {
  try {
    const llm = await import('@deepseek-ai/dsh-llm')
    if (typeof llm.createUserMessage === 'function') {
      return llm.createUserMessage({
        content: [{ type: 'text', text }],
        source: { kind: 'user' },
      })
    }
  } catch {
    // Fall back to the structural shape used by current DSH builds.
  }
  return { role: 'user', content: [{ type: 'text', text }], source: { kind: 'user' } }
}

function listSessions(ctx) {
  const s = ctx.sessions
  if (!s) return []
  if (typeof s.list === 'function') return s.list()
  if (typeof s.getAll === 'function') return s.getAll()
  if (typeof s.values === 'function') return [...s.values()]
  return []
}

async function readHistory(ctx, sessionId, limit = 50) {
  const sp = ctx.sessionPersistence
  if (!sp) return []
  if (typeof sp.page === 'function') return sp.page(sessionId, { limit })
  if (typeof sp.read === 'function') return sp.read(sessionId)
  return []
}

export function createBridge({ ctx, transport, config, log }) {
  const pendingApprovals = new Map()

  function onEvent(type, payload) {
    transport.sendSecure('event', { kind: type, ...payload })
  }

  function installEventBridge() {
    ctx.on?.('session/event', (_session, event) => {
      if (!event) return
      onEvent('session.event', {
        eventType: event.type,
        sessionId: _session?.id ?? null,
        at: Date.now(),
      })
    })
    ctx.on?.('agent/assistant-stream', ({ frame }) => {
      if (frame?.type !== 'chunk' || frame.chunk?.type !== 'text-delta') return
      onEvent('assistant.delta', { text: frame.chunk.text })
    })
  }

  function installApprovalGate() {
    ctx.on?.('tools/pre-execute', async (exec, next) => {
      const approvalId = randomUUID()
      const detail = {
        approvalId,
        tool: exec?.tool?.name ?? exec?.name ?? 'unknown',
        arguments: exec?.arguments ?? exec?.input ?? null,
        at: Date.now(),
      }
      transport.sendSecure('approval.request', detail)
      const decision = await new Promise((resolve) => {
        const timer = setTimeout(() => {
          pendingApprovals.delete(approvalId)
          resolve({ allow: false, reason: 'timeout' })
        }, config.approvalTimeoutMs)
        pendingApprovals.set(approvalId, { resolve, timer })
      })
      if (!decision.allow) {
        return { kind: 'deny', reason: decision.reason || 'denied on phone' }
      }
      return next()
    })
  }

  async function handleRpc(method, params) {
    switch (method) {
      case 'harness.ping':
        return { ok: true, at: Date.now() }

      case 'harness.session.list': {
        const sessions = await listSessions(ctx)
        return {
          sessions: (Array.isArray(sessions) ? sessions : []).map((s) => ({
            id: s.id ?? s.sessionId ?? null,
            title: s.title ?? s.name ?? null,
            updatedAt: s.updatedAt ?? s.lastActivity ?? null,
          })),
        }
      }

      case 'harness.session.history': {
        const messages = await readHistory(ctx, params.sessionId, params.limit)
        return { sessionId: params.sessionId, messages }
      }

      case 'harness.prompt': {
        if (typeof params.text !== 'string' || !params.text.trim()) {
          throw Object.assign(new Error('text is required'), { code: 'INVALID_PROMPT' })
        }
        const agent = (params.sessionId && ctx.agents?.get?.(params.sessionId)) || ctx.agents?.create?.()
        if (!agent?.followup) {
          throw Object.assign(new Error('agents service unavailable'), { code: 'AGENTS_UNAVAILABLE' })
        }
        const receipt = await agent.followup(await makeUserMessage(params.text))
        return { ok: true, receipt: receipt ?? null, sessionId: params.sessionId ?? null }
      }

      case 'harness.approval.respond': {
        const pending = pendingApprovals.get(params.approvalId)
        if (!pending) return { ok: false, reason: 'UNKNOWN_APPROVAL' }
        clearTimeout(pending.timer)
        pendingApprovals.delete(params.approvalId)
        pending.resolve({ allow: params.allow === true, reason: params.reason })
        return { ok: true }
      }

      case 'harness.cancel': {
        const agent = params.sessionId && ctx.agents?.get?.(params.sessionId)
        if (!agent?.cancel) return { ok: false, reason: 'UNSUPPORTED' }
        await agent.cancel()
        return { ok: true }
      }

      default:
        throw Object.assign(new Error(`unknown method: ${method}`), { code: 'UNKNOWN_METHOD' })
    }
  }

  function dispose() {
    for (const p of pendingApprovals.values()) clearTimeout(p.timer)
    pendingApprovals.clear()
  }

  return { installEventBridge, installApprovalGate, handleRpc, onEvent, dispose }
}
