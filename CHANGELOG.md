# Changelog

## 0.2.2

- 修复 `cordis.patch.yml`：按 DSH 官方 bundle 格式补上 `- insert:` 外层，插件行现在会真正插入并加载。
- 修复浏览器半区：client 模块 id 改为包名 `dsh-phone-link`，补上 `dsh.client.immediately: true`，入口会在启动时注册。
- `dsh.client.inject` 改为实际的侧边栏宿主包 `@deepseek-ai/dsh-client-ui-sidebar`，去掉不存在的运行时包名。
- Host 半区声明 `webServer` 注入，确保本机连接页路由可用。

## 0.2.1

- 插件对外描述改为面向普通用户的简洁介绍，不再在简介中堆砌技术细节。
- 插件主页与 README 增加官网入口：https://ds.xiangjianli.top（后续提供 App 下载）。
- 同步更新 npm 描述、插件市场目录条目与中文收录条目。

## 0.1.1

- 左侧栏「远程助手」入口：通过官方 `sidebar.footer.action` / `sidebar.panellist.actions` 插槽注册浏览器半区（client.js），点击打开连接页。
- 新版连接流程：连接页展示 2 分钟有效的 6 位唯一连接码 + 二维码；手机输码/扫码发起请求；电脑弹窗确认（显示设备名与指纹）后才绑定。
- 服务端代查：插件处理 `host.query` 帧，App 的会话列表/历史查询由服务器经长连接向电脑 DSH 取得后返回。
- `serverUrl` 默认指向公开后端 `https://harness.xiangjianli.top`，安装即用。
- 保留旧版 8 位验证码配对流程兼容。

## 0.1.0

- 首个可安装版本。
- 中文显示名「远程助手」：`displayName`、`dsh.displayName.zh`、双语描述。
- `catalog.json`：供 dsh-plugin-manager 显示中文名与分类。
- `data/plugins/mostcat1992-code__dsh-phone-link.yml`：awesome-dsh-plugin 收录条目。
- 市场收录与中文名显示说明。
- 出站 WSS 中继客户端：hello、心跳、指数退避重连、配对握手。
- 本机配对页：二维码、8 位验证码人工确认、凭证持久化（0600）。
- X25519 + HKDF-SHA256 + AES-256-GCM 端到端加密与 counter 重放保护。
- 通过 DSH 官方扩展点桥接：会话列表、历史、发消息、工具审批（超时默认拒绝）。
- npm 包结构与 `cordis.patch.yml`，支持 `dsh plugin --profile <profile> add dsh-phone-link`。
