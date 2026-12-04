# dsh-phone-link（远程助手）

[![npm](https://img.shields.io/npm/v/dsh-phone-link.svg)](https://www.npmjs.com/package/dsh-phone-link)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

**中文显示名：远程助手** · 包名：`dsh-phone-link`

> **官网 / App 下载：https://ds.xiangjianli.top**（后续 App 将在此页面提供下载）

远程助手用于把手机 App 和电脑上的 DeepSeek Harness 连接起来。绑定后，你可以在手机上查看电脑上的会话列表和聊天记录，并继续发送消息，就像在电脑前一样使用。

安装后，DSH 左侧栏会出现「远程助手」入口。点击打开连接页，页面会显示一个 **2 分钟有效的 6 位连接码和二维码**；在手机 App 输入连接码或扫码发起连接，**电脑上确认后**即可完成绑定。

本项目授权 [DSH Plugin](https://dsh-plugin.org/) 收录本仓库，并在该站展示插件信息。

> 其他收录渠道详见 [docs/PUBLISHING.md](./docs/PUBLISHING.md)。

> 这是第三方社区插件，不是 DeepSeek 官方产品。DSH 仍处于 developer preview，内部 API 可能变化。

## 安装

```bash
dsh plugin --profile web add dsh-phone-link
```

桌面版请用你的实际 profile，例如：

```bash
dsh plugin --profile desktop add dsh-phone-link
```

安装后**重启 DSH / 对应 profile** 才会加载 bundle。重启后左侧栏底部出现「远程助手」图标（与「设置」同一行），点击打开连接页。

> 如果你装的是 `0.2.1` 或更早版本，可能只看到插件已安装但没有左侧入口；请升级到 `0.2.2` 后重启 DSH。早期版本的 bundle patch 与 client 模块 id 不符合 DSH 规范，已在该版本修复。

### 中文名与目录源

`displayName` 已写入包元数据；对于只在原生列表显示英文模块名的 DSH 版本，本包也备好了目录源文件：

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

默认已指向公开可用的后端，安装后无需配置即可连接。换成你自己的后端时修改 `serverUrl` 即可。

| 配置项 | 默认值 | 说明 |
|---|---|---|
| `serverUrl` | `https://harness.xiangjianli.top` | 你的后端 HTTPS 地址 |
| `relayPath` | `/ws/v1/connect` | 中继 WebSocket 路径 |
| `pairPath` | `/phone-link/pair` | 旧版 8 位码配对页路径（保留兼容） |
| `deviceName` | `DSH desktop` | 连接页显示的电脑名称 |
| `heartbeatMs` | `30000` | 心跳间隔 |
| `reconnectMinMs` / `reconnectMaxMs` | `1000` / `30000` | 断线退避区间 |
| `approvalTimeoutMs` | `60000` | 等待手机审批的超时，超时默认拒绝 |
| `autoConnect` | `true` | 有凭证时自动连接中继 |

## 使用（新版连接流程）

1. 重启 DSH，点击左侧栏底部的「远程助手」入口，打开连接页（也可直接访问 `http://127.0.0.1:<DSH端口>/phone-link/connect`）。
2. 连接页显示 **6 位连接码 + 二维码**，有效期 2 分钟，仅本次有效。
3. 手机 App 输入这 6 位码，或扫描二维码，发起连接请求。
4. **电脑连接页弹出确认框**，显示设备名称与指纹；核对后点「同意连接」。
5. 绑定完成，插件自动保持与服务器的长连接；手机即可查看会话列表、点开会话看历史、发消息。

旧版 8 位验证码流程（`/phone-link/pair`）保留兼容，但推荐使用上面的新流程。

## 功能

- 在手机上查看电脑 DSH 的会话列表和聊天记录。
- 在手机上继续发送消息，并查看/处理工具审批。
- 通过 6 位连接码或二维码发起连接，电脑确认后才绑定，连接码 2 分钟有效。
- 电脑不需要公网 IP 或端口映射，也不需要额外安装环境。

App 下载与更多说明请访问：**https://ds.xiangjianli.top**

## 权限与风险

- 本插件拥有**本机 DSH 会话的完整控制能力**，包括发消息和批准工具调用。请只从可信来源安装，并给 pairing 验证码设置短有效期。
- 插件需要网络访问你的 `serverUrl`；不需要本地额外监听端口。
- 凭证与 X25519 私钥保存在 `~/.dsh/phone-link/state.json`，文件权限 0600。
- 工具审批默认超时拒绝，不提供持久授权（`allow-always`）。

后端接口契约见 [docs/BACKEND-API.md](./docs/BACKEND-API.md)，发布流程见 [docs/PUBLISHING.md](./docs/PUBLISHING.md)。

## License

MIT
