# Changelog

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
