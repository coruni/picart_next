# 私信 WebSocket 对接（socket.io / `/ws-message`）

> 后端契约来源：`E:\project\fantwo-core\docs\35-WebSocket连接指南.md`（socket.io 实证）
> 与 `docs/32-socket事件契约.md`（逐帧实证）、`docs/fixes/F-015`。
> 本文只记**本仓库相关**的部分，改协议时两边一起改。

## 一、连接

| 项 | 值 |
|---|---|
| 地址 | `NEXT_PUBLIC_API_BASE_URL` 去掉 `/api/v1`（线上 `https://api.cerylab.com`） |
| namespace | `/ws-message`（写在 URL 路径上） |
| 传输 path | `/socket.io/`（默认值，不在 `/api/v1` 下） |
| 协议 | socket.io v4（`EIO=4`），v2/v3 客户端被拒 400 |
| 传输方式 | **只用 `websocket`**。这台后端的 polling 握手会静默挂起（不报错也不连上），放进 `transports` 只会让开局卡到超时 |
| 鉴权 | `auth: { token }`，token 是登录接口返回的 JWT；没有/过期 → `connect_error`（`Please log in first` / `Invalid token`，`data.status_code = 401`） |
| 心跳 | Engine.IO 自动（25s / 20s） |

`io("https://host")` 连的是根 namespace `/`，**收不到任何业务事件**。

## 二、字段口径

- **事件名 camelCase，载荷字段 snake_case**：`sendMessage` 的入参是 `to_user_id` / `message_kind`，
  写错不报错，只回 `{"code":"MESSAGE_SEND_FAILED"}`。
- `to_user_id` 是 **UUID 字符串**，别 `Number()`。
- 本仓库内部模型是 camelCase（`PrivateHistoryItem` / `MessageDropdownItem`），
  **转换只在边界做**：入站载荷一律先过 `normalizePrivateHistoryItem` / `normalizePrivateConversation`，
  出站一律走 `messageSocketClient` 的语义化方法，别在页面里手拼字段。
- `is_read` / `is_recalled` 恒有；`read_at` / `recalled_at` / `recall_reason` / `payload` 是「有才传」。
- 判断撤回用 `is_recalled`，不要用 `content === ""`。
- `{list, data, meta}` 三字段并存（同源切片），新代码读 `list`，`next_cursor` 末页是 `""`。
- `connected` / `profile` 里 `nickname` / `avatar` 可能是 `null`（后端唯一允许 null 的地方）。
- 错误码是大写蛇形字符串（`MESSAGE_SEND_FAILED`），不是数字 `status_code`。

## 三、ack 优先

**每个业务事件都有 ack**，内容与该事件的响应帧相同。不要再「监听响应事件等回包」——
`privateMessage` 既是 ack 内容也是别人的广播，两个请求并发时分不清谁是谁的。

| 事件 | 入参 | ack 内容 |
|---|---|---|
| `sendMessage` | `content` / `to_user_id` / `type` / `message_kind` / `payload` | `PrivateMessageDto` |
| `getPrivateConversations` | `cursor` / `limit` | `{list, data, meta}` |
| `getPrivateHistory` | `user_id` / `cursor` / `limit` | `{list, data, meta}` |
| `readPrivateMessages` | `message_ids` | `ReadReceiptDto` |
| `readPrivateConversation` | `user_id` | `ReadResultDto` |
| `recallPrivateMessage` | `message_id` / `reason` | `PrivateMessageDto`（`is_recalled=true`） |
| `getUnreadCount` | 无 | `UnreadCountDto`（七字段） |
| `markAllAsRead` | `type`（**只能 `private`/`system`/`notification`**，传 `all` 会 `MARK_ALL_READ_FAILED`） | `{success, message}` |
| `getHistory` | `page` / `limit` | `{list, meta}`（meta 是 `total/page/limit/total_pages`，与私信不同） |
| `ping` / `getProfile` | 无 | `pong` / `profile` |
| `subscribeUserStatus` / `unsubscribeUserStatus` | `user_id` | 无 ack，结果走 `userStatus` 事件 |

## 四、代码落点

| 职责 | 文件 |
|---|---|
| 连接 / 重连 / ack / 语义化方法 | `src/lib/message-socket.ts` |
| 会话列表、未读、全局监听 | `src/stores/useMessageNotificationStore.ts` |
| 聊天详情（收发 / 已读 / 撤回 / 在线状态） | `src/components/message/MessageCenterDetailRoute.client.tsx` |

对外只暴露这些口子，页面不要再 `socket.emit` 手拼字段：

```ts
messageSocketClient.request<T>(event, payload?, timeoutMs?)   // 其它事件 + ack
messageSocketClient.sendPrivateMessage(toUserId, content, kind?, payload?)
messageSocketClient.markPrivateMessagesRead(messageIds)
messageSocketClient.readPrivateConversation(userId)
messageSocketClient.recallPrivateMessage(messageId, reason?)
messageSocketClient.subscribeUserStatus(userId) / unsubscribeUserStatus(userId)
messageSocketClient.isConnected
```

## 五、本次修复（2026-12-03）

| # | 问题 | 影响 | 修法 |
|---|---|---|---|
| 1 | 载荷全按 camelCase 收发（`toUserId` / `messageKind` / `senderId` / `unreadCount`…） | **私信完全发不出去**，回 `MESSAGE_SEND_FAILED`；收到的消息 `senderId` 是 `undefined`，气泡和未读都对不上 | 类型与读写全部改 snake_case，入站过统一 normalizer |
| 2 | `sendMessage` 只在 socket 已连接时发，没连就静默 return | 断线时点了发送，输入框还在、消息没了 | 未连接退回 REST `POST /message/private/{user_id}`；失败撤掉乐观气泡并提示 |
| 3 | 图片消息 `content: undefined` | 字段被 JSON 丢掉，正文必填校验失败 | 统一传 `""` |
| 4 | 撤回发 `messageId` 且先改 UI | 必失败，但界面显示「已撤回」 | 改 `message_id`，等 ack 成功再改状态 |
| 5 | 已读上报 `{ messageIds }` | 未读红点不清 | 改 `message_ids` |
| 6 | 在线状态 `{ userId }` / 读 `payload.userId` | 永远显示离线 | 改 `user_id` / `is_online` / `last_seen_at` |
| 7 | `request()` 靠监听响应事件 + FIFO 配对 | 并发请求会串，`privateMessage` 广播会把别人的消息当回包 | 改 ack 回调，错误帧按 `code` 转异常 |
| 8 | 会话列表只读 `response.data`，历史只读 `res.data.data.data` | 后端删 `data` 后列表全空 | 读 `list`，`data` 兜底 |
| 9 | 重连上限 5 次 | 断网久一点就永久离线，只能刷新页面 | 无限重连 + 页面可见/网络恢复时补连 |
| 10 | 系统通知点击用 `message.counterpartId` | 私信 DTO 没这个字段，跳转到 `/message/private/undefined` | 用收发双方里不是我的那个 uid |
| 11 | 401 时无限重连、不换 token | 控制台反复 `Invalid token`，永不恢复 | 收到 401 先调 store 的 `refreshAccessToken` 换新 token 再重连；连换两次仍失败就停连 |

验证：真实账号在 `testend.cerylab.com` 上跑通 —— `sendMessage` ack 回落库消息体、
对端收到 `privateMessage`（13 字段全 snake_case）、`readPrivateMessages` / `readPrivateConversation` /
`recallPrivateMessage` / `getPrivateConversations` / `getUnreadCount` / `getHistory` 的 ack 均正常，
图片消息带 `content: ""` 可发送。

## 六、排查速查

| 现象 | 原因 |
|---|---|
| 连上了收不到事件 | namespace 写成 `/`（URL 少了 `/ws-message`） |
| `Invalid token` 但确认传了 token | token 不是这套后端签发的，或已过期。看 `connect_error` 日志尾部：`token: 无 uid…` = 老 NestJS 的 token（只有 `sub`、数字 id、30 天），换到新后端必然被拒；`剩余 -30s` = 过期 |
| 400 带 Origin / 404 | 服务端 CORS 未修 / path 写成 `/api/v1/socket.io/` |
| 发送失败但连接正常 | 载荷字段写成 camelCase，或 `to_user_id` 不是字符串 |
| 连不上也不报错、十几秒才超时 | `transports` 里放了 `polling` |
| 跨实例后字段变 `ID` / `SenderID` | 服务端 adapter 用回 msgpack parser（必须 JSON） |
