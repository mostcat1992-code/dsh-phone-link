/* dsh-phone-link 浏览器半区：左侧“远程助手”入口
 * 通过官方 sidebar.footer.action 插槽挂载，点击后在右侧面板打开连接页。
 * 产物入库，无构建步骤。 */
window.__ModuleLoader__.load({
  id: 'dsh-phone-link-client',
  factory: (require) => {
    var module = { exports: {} }
    var exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })

    var React = require('react')
    var LABEL = '远程助手'
    var CONNECT_PATH = '/phone-link/connect'
    var injected = function () {
      return { open: open }
    }

    async function resolveUrl() {
      // Web 版：同域相对路径即可；Desktop dsh-app 协议：向宿主问本机地址
      if (location.protocol !== 'dsh-app:') return CONNECT_PATH
      try {
        var res = await fetch('/phone-link/launch', { credentials: 'same-origin' })
        var data = await res.json()
        if (data.ok && data.url) return data.url
      } catch (_) {}
      return CONNECT_PATH
    }

    async function open() {
      var target = await resolveUrl()
      if (location.protocol === 'dsh-app:') {
        window.open(target, '_blank', 'noopener,noreferrer')
      } else {
        try {
          var api = require('@deepseek-ai/dsh-client-ui-sidebar')
          if (api && api.sidebarRight && api.sidebarRight.openTab) {
            api.sidebarRight.openTab('browser', target, { title: LABEL })
            return
          }
        } catch (_) {}
        window.open(target, '_blank', 'noopener,noreferrer')
      }
    }

    function Icon() {
      return React.createElement('svg', {
        viewBox: '0 0 24 24', 'aria-hidden': true, focusable: false,
        style: { width: 16, height: 16, display: 'block', flexShrink: 0 },
        fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round',
      },
        React.createElement('rect', { x: 6, y: 2, width: 12, height: 20, rx: 2 }),
        React.createElement('path', { d: 'M11 18h2' })
      )
    }

    function Entry(props) {
      var onClick = function () {
        if (props.onDismiss) props.onDismiss()
        void props.inject.open()
      }
      var MenuItemButton
      try { MenuItemButton = require('@deepseek-ai/dsh-client-ui-primitives').MenuItemButton } catch (_) {}
      if (MenuItemButton) {
        return React.createElement(MenuItemButton, { icon: React.createElement(Icon), onSelect: onClick }, LABEL)
      }
      return React.createElement('button', {
        type: 'button', title: LABEL, onClick: onClick,
        style: { display: 'flex', alignItems: 'center', gap: 8, padding: 8, border: 0, background: 'transparent', color: 'inherit', cursor: 'pointer', font: 'inherit' },
      }, React.createElement(Icon), props.wide ? LABEL : null)
    }

    var inject = ['slots']

    function apply(ctx) {
      // 新版本宿主：侧边栏底部动作区（与“设置”同一行），并兼容折叠态
      ctx.effect(function () {
        return ctx.slots.inject('sidebar.footer.action', function () {
          return ctx.slots.register(
            { name: 'sidebar.footer.action', id: 'dsh-phone-link', inject: injected },
            Entry
          )
        })
      }, 'dsh-phone-link: sidebar entry')

      // 兼容把入口收进“更多”菜单的宿主
      ctx.effect(function () {
        return ctx.slots.inject('sidebar.panellist.actions', function () {
          return ctx.slots.register(
            { name: 'sidebar.panellist.actions', id: 'dsh-phone-link-more', inject: injected },
            Entry
          )
        })
      }, 'dsh-phone-link: more menu entry')
    }

    exports.apply = apply
    exports.inject = inject
    return module.exports
  },
})
