# 项目约定

- 所有业务 ID 均为 UUID 字符串，禁止使用 Number、parseInt、parseFloat 转换 ID；API 请求、组件 props、状态、映射键、比较与路由均保留字符串。数值转换仅适用于页码、计数、金额等真正的数值字段。

# API 契约

- SDK（`@hey-api/client-fetch`）返回 `{ data, response }`，**`response.data` 才是后端响应体**，后端体再包一层 `{ code, message, data }`。列表数据在 `response.data.data.data`。读列表务必用 `dashboard/utils.ts` 的 `unwrapList` / `unwrapPageMeta`，不要手写 `response.data.data`。
- `openapi.json` 已过期，字段名与结构都不可信（声明 `data.list` / `meta.total_pages`，线上是 `data.data` / `meta.totalPages`）。以线上实测为准。
- 后端字段大小写不统一：多数接口 camelCase，但 `order` 用 `order_no`。读取时做兼容回退。
- 鉴权 token 与 `Device-Id` 请求头绑定，缺失或不匹配即 401；refresh-token 同样要求该头。curl 探测 401 先检查是否是漏了设备头，不要误判为后端权限问题。
