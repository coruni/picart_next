# 项目约定

- 所有业务 ID 均为 UUID 字符串，禁止使用 Number、parseInt、parseFloat 转换 ID；API 请求、组件 props、状态、映射键、比较与路由均保留字符串。数值转换仅适用于页码、计数、金额等真正的数值字段。
