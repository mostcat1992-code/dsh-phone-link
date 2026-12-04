# dsh-phone-link（远程助手）

[![npm](https://img.shields.io/npm/v/dsh-phone-link.svg)](https://www.npmjs.com/package/dsh-phone-link)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

**中文显示名：远程助手** · 包名：`dsh-phone-link`

> 收录说明：可按 [docs/PUBLISHING.md](./docs/PUBLISHING.md) 提交到 DSH Plugin Hub（https://dsh-plugin.org/）与 awesome-dsh-plugin 目录；提交动作由维护者完成。

把手机 App 安全地接到本机正在运行的 DeepSeek Harness（DSH）会话：手机看会话、发消息、处理工具审批；插件只做进程内桥接，不新增端口、不启动子进程、不需要 Tailscale 或额外运行时。

> 这是第三方社区插件，不是 DeepSeek 官方产品。DSH 仍处于 developer preview，内部 API 可能变化。

## 安装

```bash
dsh plugin --profile web add dsh-phone-link
```

桌面版请用你的实际 profile，例如：

```bash
dsh plugin --profile desktop add dsh-phone-link
```

安装后**重启 DSH / 对应 profile** 才会加载 bundle。

### 在 DSH 里显示中文名「远程助手」

DSH 原生插件列表只显示英文模块名，没有官方的本地化显示名字段。中文名由社区插件提供，本包已备好目录源文件：

- 安装 [dsh-plugin-manager](https://github.com/2768651338/dsh-plugin-manager) 后，把本仓库的 `catalog.json` 注册到 `~/.dsh/plugin-manager/catalog-sources.json`：

```json
{
  "version": 1,
  "sources": [
    {
      "id": "phone-link",
      "url": "https://raw.githubusercontent.com/mostcat1992-code/dsh-phone-link/main/catalog.json"
    }
  ]
}
```

重启 DSH 后，在「设置 → 插件 → 插件管家」中即显示为 **远程助手**（English: Phone Link）。也可以在该插件卡片里点「编辑备注」自行改名。装了 `dsh-gui-hanhua` 或 `dsh-harness-zh-cn` 的用户也会得到中文界面。

卸载：

```bash
dsh plugin --profile web remove dsh-phone-link
```

## 配置

在插件配置里至少设置 `serverUrl` 为你自己的后端地址，默认是占位符 `https://api.example.com`，未修改时配对页会拒绝工作。

| 配置项 | 默认值 | 说明 |
|---|---|---|
| `serverUrl` | `https://api.example.com` | 你的后端 HTTPS 地址 |
| `relayPath` | `/ws/v1/connect` | 中继 WebSocket 路径 |
| `pairPath` | `/phone-link/pair` | 本机配对页路径（挂在 DSH 自带 Web 服务上） |
| `deviceName` | `DSH desktop` | 配对页显示的电脑名称 |
| `heartbeatMs` | `30000` | 心跳间隔 |
| `reconnectMinMs` / `reconnectMaxMs` | `1000` / `30000` | 断线退避区间 |
| `approvalTimeoutMs` | `60000` | 等待手机审批的超时，超时默认拒绝 |
| `autoConnect` | `true` | 有凭证时自动连接中继 |

## 使用

1. 在 DSH 插件配置中填好 `serverUrl`。
2. 重启 DSH，浏览器打开 `http://127.0.0.1:<DSH端口>/phone-link/pair`。
3. 用手机 App 扫描页面上的二维码，确认服务器域名和本机公钥指纹。
4. 手机显示 8 位验证码后，**在电脑这个页面上**输入并确认。
5. 配对完成后插件自动连接中继，手机即可看到会话并发消息。

## 它做了什么

- 出站 WSS 连接你的中继，转发端到端加密的业务帧；电脑不需要公网 IP 或端口映射。
- 通过 DSH 官方扩展点 `agents` / `sessions` / `sessionPersistence` / `tools/pre-execute` 读写会话、投递消息、转发工具审批。
- 会话内容不经过你的后端落库；后端只做账号、配额计量和密文路由。

## 权限与风险

- 本插件拥有**本机 DSH 会话的完整控制能力**，包括发消息和批准工具调用。请只从可信来源安装，并给 pairing 验证码设置短有效期。
- 插件需要网络访问你的 `serverUrl`；不需要本地额外监听端口。
- 凭证与 X25519 私钥保存在 `~/.dsh/phone-link/state.json`，文件权限 0600。
- 工具审批默认超时拒绝，不提供持久授权（`allow-always`）。

后端接口契约见 [docs/BACKEND-API.md](./docs/BACKEND-API.md)，发布流程见 [docs/PUBLISHING.md](./docs/PUBLISHING.md)。

## License

MIT
