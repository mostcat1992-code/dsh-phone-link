import { createBridge } from './bridge.js'
import { ensureState, registerRoutes, saveState } from './pairing.js'
import { RelayTransport } from './transport.js'

export const name = 'phone-link'
export const inject = ['webServer']

let SchemaFallback = null
try {
  const mod = await import('@deepseek-ai/schemastery')
  SchemaFallback = mod.default ?? mod
} catch {
  SchemaFallback = null
}

export const Config = SchemaFallback
  ? SchemaFallback.object({
      serverUrl: SchemaFallback.string().default('https://harness.xiangjianli.top'),
      relayPath: SchemaFallback.string().default('/ws/v1/connect'),
      pairPath: SchemaFallback.string().default('/phone-link/pair'),
      deviceName: SchemaFallback.string().default('DSH desktop'),
      heartbeatMs: SchemaFallback.number().default(30000),
      reconnectMinMs: SchemaFallback.number().default(1000),
      reconnectMaxMs: SchemaFallback.number().default(30000),
      approvalTimeoutMs: SchemaFallback.number().default(60000),
      autoConnect: SchemaFallback.boolean().default(true),
    })
  : {
      serverUrl: 'https://harness.xiangjianli.top',
      relayPath: '/ws/v1/connect',
      pairPath: '/phone-link/pair',
      deviceName: 'DSH desktop',
      heartbeatMs: 30000,
      reconnectMinMs: 1000,
      reconnectMaxMs: 30000,
      approvalTimeoutMs: 60000,
      autoConnect: true,
    }

export async function apply(ctx, config = {}) {
  const log = ctx.logger ?? console
  const state = await ensureState()
  let currentSession = null

  const transport = new RelayTransport({
    config,
    identity: state.identity,
    device: state.device,
    log,
    onRpc: (method, params) => bridge.handleRpc(method, params),
    onEvent: (type, payload) => {
      if (type === 'connected') log?.info?.('phone connected: %s', payload.connectionId)
    },
  })

  const bridge = createBridge({ ctx, transport, config, log })
  bridge.installEventBridge()
  bridge.installApprovalGate()

  registerRoutes(ctx, config, {
    setState: (s) => {
      state.deviceId = s.deviceId
      state.identity = s.identity
    },
    setSession: (s) => {
      currentSession = s
    },
    getSession: () => currentSession,
    onPaired: async (result) => {
      state.device = {
        deviceId: result.device?.deviceId ?? state.deviceId,
        tokens: result.tokens,
        phoneIdentityKey: result.peer?.identityKey ?? result.phone?.identityKey ?? null,
      }
      await saveState(state)
      transport.device = state.device
      if (config.autoConnect !== false) transport.start()
    },
  })

  if (config.autoConnect !== false && state.device?.tokens?.accessToken) {
    transport.start()
  } else if (config.serverUrl?.includes('example.com')) {
    log?.warn?.('[phone-link] set serverUrl in plugin config before pairing')
  }

  ctx.effect(() => () => {
    transport.stop()
    bridge.dispose()
  })
}
