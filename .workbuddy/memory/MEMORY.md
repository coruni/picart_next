# 项目约定

- 所有业务 ID 均为 UUID 字符串，禁止使用 Number、parseInt、parseFloat 转换 ID；API 请求、组件 props、状态、映射键、比较与路由均保留字符串。数值转换仅适用于页码、计数、金额等真正的数值字段。

# API 契约

- SDK（`@hey-api/client-fetch`）返回 `{ data, response }`，**`response.data` 才是后端响应体**，后端体再包一层 `{ code, message, data }`。列表数据在 `response.data.data.data`。读列表务必用 `dashboard/utils.ts` 的 `unwrapList` / `unwrapPageMeta`，不要手写 `response.data.data`。
- `openapi.json` 已在 2026-12-10 更新，新接口（如 `UserController_recommendRandom`）已收录；但历史部分字段名仍可能与线上不符（声明 `data.list` / `meta.total_pages`，线上是 `data.data` / `meta.totalPages`）。改代码前仍需线上实测确认。
- 后端字段大小写不统一：多数接口 camelCase，但 `order` 用 `order_no`。读取时做兼容回退。
- 鉴权 token 与 `Device-Id` 请求头绑定，缺失或不匹配即 401；refresh-token 同样要求该头。curl 探测 401 先检查是否是漏了设备头，不要误判为后端权限问题。
- **测试环境是 `testend.cerylab.com`（见 `.env` 的 `NEXT_PUBLIC_API_BASE_URL`），不是 `api.cerylab.com`。** 新接口可能只在该环境可用。

# 第三方登录

- QQ / 微信 / GitHub 统一走 OAuth2 授权码流程：`GET /user/oauth/{provider}/web/url` 取 `{ url, state }` → 整页跳转 → 平台回调 `/oauth/callback?code=&state=` → `POST /user/oauth/{provider}/web/callback`（body `{ code, state }`）换本站 token。
- QQ / 微信的 `GET .../web/callback` 重定向模式已于 2026-11-28 废弃，只用 POST 的 SPA 模式。
- `state` 由后端签发，不能自加字段；回调页靠 `sessionStorage("oauth-provider")` 识别来源平台，URL `?provider=` 兜底。
