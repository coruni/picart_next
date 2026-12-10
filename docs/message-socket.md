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
| 心跳 | Engine.IO 自动（25s / 20s）；另有客户端每 60s 的业务 `ping`（见第七节） |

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
| 对方在线状态过几分钟变离线、但没收到下线推送 | presence TTL(300s) 过期；业务 `ping` 没在发（第七节） |
| 切回页签后发不出消息、也没重连 | 假在线：连接被掐但 js 层仍 `connected`，靠切回时的 ping 探活纠正（第七节） |

## 七、心跳与回前台探活（2026-12-10）

### 两层心跳，别混

| 层 | 谁发 | 周期 | 作用 | 要不要写 |
|---|---|---|---|---|
| 传输层 Engine.IO | **服务端发 ping**，客户端自动回 pong | 25s / 20s 超时 | 判活连接，45s 无包就 `ping timeout` 断线重连 | 不写，`engine.io-client` 内置 |
| 业务层 `ping` 事件 | 客户端 | 60s | `Presence.Touch()` 续 presence 的 Redis TTL | `src/lib/message-socket.ts` |

业务心跳**不是**给传输层判活用的。它只解决一件事：服务端 `PresenceTTL = 300s`，
连接建立时写一次 TTL，之后没有任何续期 —— 用户挂机 5 分钟后 `IsOnline()` 返回 false，
但**不会有下线广播**，在线状态会悄悄变灰（聊天页订阅了 `userStatus`，所以是可见的 UI 问题）。

### 实现要点

| 项 | 值 / 做法 |
|---|---|
| 周期 | `PRESENCE_HEARTBEAT_INTERVAL = 60000`（TTL 的 1/5，留抖动余量） |
| 触发点 | `connect` 事件里立刻发一次 + `setInterval`；`disconnect` / `offline` / 页签切走时清掉 |
| 接口 | `request("ping", {}, 5000)` 等 ack（正常 ack 内容无 `code`，不会被判成错误帧） |
| 页签切走 | 立即 `stopHeartbeat()`；浏览器会把后台 interval 节流到分钟级，留着只会在切回时堆一批超时 |
| 失败处理 | 只有 **ack 超时**才算链路死，且**连续 2 次**才重建。服务端明确回错误帧说明链路通着，不计票 |
| 重建方式 | 掐 `socket.io.engine.close()`，让 manager 按 `reconnection` 自己重连。**不能**用 namespace 的 `disconnect()`（带「手动断开」语义会把自动重连关掉） |

### 切回页签三种分支

`visibilitychange` 回到 `visible` 时按离开时长分流（`PRESENCE_RESET_THRESHOLD = 240000`）：

| 状态 | 动作 |
|---|---|
| 未连接 | `socket.connect()` |
| 离开 ≥ 240s | `forceReconnect()`：presence key 大概率已过期，必须重连让 `HandleConnected` 重新登记在线（`Touch` 只在 key 还在时续期，**不会重建**） |
| 离开 < 240s | `startHeartbeat()`：立刻发一次 ping 探活，兜住「连接被掐但 js 层仍 `connected`」的假在线 |

阈值取 240s 而不是 300s：最后一次 ping 可能发生在切走前 60s，实际剩余寿命最短只有 240s。

`online`（网络恢复）同样走探活分支；`offline` 直接停心跳，避免断网期间白攒失败次数。

### 已知边界

`userStatusChanged` 只在下线时推，**没有「重新上线」的补偿推送**给之前订阅过的人。
聊天页目前靠切回时重连触发服务端重发，如果将来发现状态长期不刷新，
需要在重连后主动 `getUserStatus` 拉一次。
