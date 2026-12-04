# 后端接口契约 v1

插件只依赖下面这些接口。所有 URL 都基于插件配置中的 `serverUrl`，请求体为 JSON，时间字段为 Unix 毫秒。

## 1. 创建配对会话

`POST /api/v1/pairing/sessions`

```json
{
  "v": 1,
  "device": {
    "deviceId": "UUID",
    "name": "DSH desktop",
    "role": "host",
    "platform": "desktop",
    "identityKey": "32字节 X25519 公钥的 base64url",
    "clientVersion": "0.1.0"
  }
}
```

响应：

```json
{
  "v": 1,
  "sessionId": "UUID",
  "expiresAt": 1790000000000,
  "ticket": "32 随机字节的 base64url",
  "qrUrl": "https://api.example.com/pair#v1.<ticket>",
  "host": { "deviceId": "...", "identityKey": "..." }
}
```

要求：ticket 至少 256 bit 熵、TTL 建议 180 秒、单次消费、服务端只存摘要；响应 `Cache-Control: no-store`。

## 2. 手机领取验证码

手机端实现（不属于本插件）：扫码后 `resolve` ticket、`claim` 设备、展示 8 位验证码。验证码只在手机安全界面显示，电脑端查询接口不得返回。

## 3. 电脑端确认绑定

`POST /api/v1/pairing/sessions/{sessionId}/host/confirm`

```json
{ "v": 1, "verificationCode": "00123456" }
```

成功响应至少包含：

```json
{
  "device": { "deviceId": "...", "identityKey": "..." },
  "peer": { "deviceId": "...", "identityKey": "手机 X25519 公钥" },
  "tokens": {
    "accessToken": "...",
    "accessTokenExpiresAt": 1790000000000,
    "refreshToken": "...",
    "refreshTokenExpiresAt": 1790003000000
  }
}
```

要求：完整有效格式的最终提交只允许一次；正确或错误都先持久化结果；错误码 `PAIRING_ATTEMPT_USED` 时不允许改码重试。

## 4. 中继 WebSocket

地址：`relayPath`，默认 `/ws/v1/connect`。使用 `Authorization: Bearer <accessToken>` 建连。

帧信封：

```json
{ "v": 1, "id": "UUID", "type": "hello", "timestamp": 1790000000000, "payload": {} }
```

插件发送的帧类型：

- `hello`：角色、deviceId、identityKey、协议版本、能力。
- `ping` / `pong`：心跳。
- `connect.accepted`：确认连接并携带 `grantId`。
- `data`：加密业务帧，外层含 `connectionId`、`counter`、`sealed`、`kind`。

插件接收的帧类型：

- `hello.ack`：`connectionId`、心跳间隔、能力。
- `connect.incoming`：`connectionId`、`peerIdentityKey`、`grantId`。
- `data`：加密业务帧。
- `rpc.response` / `rpc.error`：RPC 结果。
- `error`：可重试或致命错误。

## 5. 加密

当前 v1 使用 X25519 + HKDF-SHA256 + AES-256-GCM（不是 Noise IK，后续可升级）：

- 双方静态 X25519 私钥只存在设备本地；公钥在配对时交换。
- 会话密钥：`HKDF-SHA256(shared, salt=connectionId, info="dsh-phone-link/v1", 32)`。
- 每个方向独立递增 `counter`，AAD 绑定 `connectionId:counter`，重复或乱序帧直接丢弃。
- 外层明文 `kind=prompt` 与 `grant_id` 仅供中继计量，不包含对话内容。

## 6. 配额

插件不判断会员等级。App 每次发消息前向后端 `/quota/consume` 取签名 grant；中继验签、单次消费并计数，超限直接不转发。后端应保证 fork 本插件也无法绕过中继计量。
