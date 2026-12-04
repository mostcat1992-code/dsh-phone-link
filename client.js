/* dsh-phone-link 浏览器半区：左侧「远程助手」入口。
 * 遵循 DSH 官方 UI 插件模板：模块 id 必须等于包名，dsh.client.immediately
 * 让浏览器在启动时注册工厂，slots 插槽由 dsh-client-ui-sidebar 声明。 */

window.__ModuleLoader__.load({
  id: 'dsh-phone-link',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const LABEL = '远程助手'
    const CONNECT_PATH = '/phone-link/connect'

    async function resolveUrl() {
      // Web 版：同域相对路径即可。
      if (location.protocol !== 'dsh-app:') return CONNECT_PATH
      // Desktop dsh-app 协议：向宿主询问本机连接页地址。
      try {
        const res = await fetch('/phone-link/launch', { credentials: 'same-origin' })
        const data = await res.json()
        if (data && data.ok && data.url) return data.url
      } catch (_) {}
      return CONNECT_PATH
    }

    async function open() {
      const target = await resolveUrl()
      window.open(target, '_blank', 'noopener,noreferrer')
    }

    function Icon() {
      return h('svg', {
        viewBox: '0 0 24 24', 'aria-hidden': true, focusable: false,
        style: { width: 16, height: 16, display: 'block', flexShrink: 0 },
        fill: 'none', stroke: 'currentColor', strokeWidth: 2,
        strokeLinecap: 'round', strokeLinejoin: 'round',
      },
        h('rect', { x: 6, y: 2, width: 12, height: 20, rx: 2 }),
        h('path', { d: 'M11 18h2' }),
      )
    }

    function Entry(props) {
      const onClick = () => {
        if (typeof props.onDismiss === 'function') props.onDismiss()
        void open()
      }
      return h('button', {
        type: 'button',
        title: LABEL,
        onClick,
        style: {
          display: 'flex', alignItems: 'center', gap: 8,
          padding: 8, border: 0, background: 'transparent',
          color: 'inherit', cursor: 'pointer', font: 'inherit',
        },
      }, h(Icon), props.wide ? LABEL : null)
    }

    function face() {
      return { open }
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        // 侧边栏底部动作区：与「设置」同一行。
        ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
          name: 'sidebar.footer.action',
          id: 'dsh-phone-link',
          order: 100,
          label: LABEL,
          inject: face,
        }, Entry))

        // 兼容把入口收进左侧「更多」菜单的宿主。
        ctx.slots.inject('sidebar.panellist.actions', () => ctx.slots.register({
          name: 'sidebar.panellist.actions',
          id: 'dsh-phone-link-more',
          order: 100,
          label: LABEL,
          inject: face,
        }, Entry))
      },
    }
  },
})
