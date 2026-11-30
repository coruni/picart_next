# Web 端 OpenAPI 兼容层（交接给后端）

新导出的 `openapi.json` 与前端实际调用存在缺口。前端不直接改用户每次导出的源文件，
而是在生成 client 前跑 `scripts/patch-openapi.mjs`，把旧版入参补回 `.openapi.patched.json`。
`openapi-ts.config.ts` 读补丁后的副本，`.gitignore` 已忽略该副本。

重跑方式：`pnpm openapi`。

当前补丁统计（第五版 spec，2026-11-30）：requestBody 2 处、query 参数 101 个、
响应字段 20 个、上传 body 字段 2 个、分页类型 0 处、设备头 4 处。

> 第五版后端补齐了 19 个 `requestBody`、统一了 `page`/`limit` 类型、给排序补了枚举，
> 前端已删掉补丁表里对应条目，并按新签名重接了所有调用点。

## 一、缺失 requestBody（还剩 2 个）

只剩支付回调，前端不调这两个接口，留着是为了生成 client 不丢参数：

- `POST /payment/notify/alipay`
- `POST /payment/notify/wechat`

已补齐并从补丁表移除的 19 个：`POST /article/{id}/dislike`、`POST /article/{id}/like`、
`PATCH /config`、`POST /decoration/activity`、`POST /decoration/gift`、`POST /emoji/upload`、
`POST /invite`、`POST /message/batch`、`POST /message/private/read-batch`、
`POST /message/private/recall/{id}`、`POST /upload/avatar`、`POST /upload/file`、
`POST /upload/migration/process`、`POST /user/commission/calculate`、
`POST /user/commission/config`、`POST /user/email/verification`、
`POST /user/oauth/github/callback`、`POST /user/password/change`、`POST /user/password/reset`。

## 二、缺失 query 参数（35 个接口、105 个定义，实际补回 101 个）

完整参数定义见 `scripts/openapi-legacy-inputs.json`；其中 4 个后端已补，生成时自动跳过。主要类型：

- 列表筛选：`status` / `type` / `category` / `tag` / `keyword` / `sort` / `order`
- 翻页：`cursor` / `page` / `limit`
- 详情与关系：`user_id` / `article_id` / `parent_id` / `is_active` / `scene`

## 三、响应字段缺失（补在 11 个 schema 上）

- `dto.ArticleDto`：`collection`、`isHot`
- `dto.CategoryBriefDto`：`parentId`、`parent`
- `dto.CollectionDetailDto`：`user`
- `dto.UserDto`：`certification`、`updatedAt`、`banReason`、`inviteCode`、
  `membershipStartDate`、`articles`
- `dto.AuthorBriefDto`：`isMember`
- `dto.RoleBriefDto`：`permissions`
- `dto.CommentArticleBriefDto`：`images`
- `dto.SearchStatusDto`：`documentCount`、`indexSize`
- `dto.DecorationDto`：`canDirectEquip`、`userExpiresAt`
- `dto.CommentDto`：`isAuthorLiked`
- `dto.CollectionDto`：`user`

字段名保留旧版 camelCase 是为了让旧代码先编译通过；后端补齐后前端需要再统一切到 snake_case。

## 四、spec 自相矛盾 / 类型写错

这几处不是「旧参数丢失」，而是本次导出里的定义错误，修在 `scripts/patch-openapi.mjs`：

1. `GET /banners/active`：example 是 `{ data: { list: [] } }`，schema 却是单个
   `dto.BannerDto`。补丁改为 `dto.BannerDto[]`，前端才能拿到轮播数组。
2. `POST /upload/file`：inline multipart body 只写了 `file` + `scene(3 值)`，漏了
   `metadata`（前端秒传用的 hash/name JSON），`scene` 枚举也少了 `other`（背景图、
   认证材料、合集封面、配置图片都用它）。补丁在 `bodyProperties` 里补回这两个声明。
   **请后端确认**：`metadata` 是否仍用于秒传；`other` 是否仍接受，若不接受请给一个
   通用场景值，前端再统一替换。
3. `PATCH /config`：第五版后端自带 requestBody（`dto.ConfigRequest`，字段是
   `key`/`value`/`group`/`type`/`public`/`description`，**没有 `id`**）。前端仍按旧习惯
   传 `id`（Go 解码会忽略未知字段，不影响请求），后续可去掉。若后端其实要按 id 更新，
   请把 `id: string` 补进 `dto.ConfigRequest`。
4. `did` / `Device-Id` 设备头：部分接口标成必填，但设备号由客户端初始化时统一注入，
   单接口不该要求调用方再传一次，补丁改为非必填。
5. ~~`page` / `limit` 类型不统一~~：第五版已全量改成 `integer`，补丁不再归一（0 处）。
6. `GET /category`（分类列表）是 GET，spec 明确 `body?: never`，**不需要 requestBody**；
   第五版 spec 原生一个 query 参数都没写，7 个参数（`page` / `limit` / `name` /
   `status` / `parent_id` / `sort_by` / `sort_order`）全靠补丁表补回。其中两处和第五版对不上：
   - `parent_id` 补丁写成 `number`，但 `dto.CategoryDto` / `dto.CreateCategoryRequest` /
     `dto.UpdateCategoryRequest` 的 `parent_id` 都是 `string`（uuid）。管理端传 `0`
     表示根级，序列化成 `"0"` 后与前端根级判断能对上，但类型应统一成 string。
   - `sort_order` 补丁没有 enum，管理端传 `"ASC"`；第五版其它列表接口的 enum 是
     `asc` / `desc`。分类排序可能静默回退默认序。

   **请后端确认这两个取值**，前端暂不改行为（怕后端实际只认旧值）。

## 五、后端确认过的字段语义

- `DtoDecorationInputRequest` 没有 `required_likes` / `required_comments`：
  这两个门槛属于来源活动（`decoration_activities`），不是装饰品自身的列。
  管理端创建装饰时已不再提交这两个字段。
- `DtoCertificationDto` 没有 `updated_at`，前端认证列表不再读这个字段。

## 六、删除兼容层的条件

后端把下列缺口全部补回后：

- 101 个 query 参数、20 个响应字段；
- `GET /banners/active` 响应改成数组；
- `POST /upload/file` 的 `metadata` 与 `scene=other`（或给出替代场景值）；
- 4 处设备头改成非必填；
- 2 个支付回调的 `requestBody`（或确认前端不需要、由前端删掉这两条补丁）。

收尾步骤：

1. 删掉 `scripts/patch-openapi.mjs` 和 `scripts/openapi-legacy-inputs.json`；
2. `package.json` 的 `openapi` 改回 `openapi-ts`；
3. `openapi-ts.config.ts` 的 `input` 改回 `./openapi.json`；
4. 重新跑 `pnpm openapi` + `pnpm typecheck`，把前端残留的 camelCase 字段统一切到 snake_case。
