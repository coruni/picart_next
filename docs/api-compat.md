# Web 端 OpenAPI 兼容层（交接给后端）

新导出的 `openapi.json` 与前端实际调用存在缺口。前端不直接改用户每次导出的源文件，
而是在生成 client 前跑 `scripts/patch-openapi.mjs`，把旧版入参补回 `.openapi.patched.json`。
`openapi-ts.config.ts` 读补丁后的副本，`.gitignore` 已忽略该副本。

重跑方式：`pnpm openapi`。

当前补丁统计：requestBody 21 处、query 参数 105 个、响应字段 20 个、
分页类型 25 处、设备头 4 处。

## 一、缺失 requestBody（21 个）

后端新增 requestBody 后，可删掉 `scripts/openapi-legacy-inputs.json` 中对应条目。

- `POST /article/{id}/dislike`
- `POST /article/{id}/like`
- `PATCH /config`
- `POST /decoration/activity`
- `POST /decoration/gift`
- `POST /emoji/upload`
- `POST /invite`
- `POST /message/batch`
- `POST /message/private/read-batch`
- `POST /message/private/recall/{id}`
- `POST /payment/notify/alipay`
- `POST /payment/notify/wechat`
- `POST /upload/avatar`
- `POST /upload/file`
- `POST /upload/migration/process`
- `POST /user/commission/calculate`
- `POST /user/commission/config`
- `POST /user/email/verification`
- `POST /user/oauth/github/callback`
- `POST /user/password/change`
- `POST /user/password/reset`

## 二、缺失 query 参数（35 个接口、105 个参数）

完整参数定义见 `scripts/openapi-legacy-inputs.json`。主要类型：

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
2. `PATCH /config`：请求体 `id` 写成 `integer`，而 `dto.ConfigDto.id` 是 `string`。
   补丁数据里改为 `string`，否则批量保存配置会把 ID 精度截掉。
3. `page` / `limit`：同一份分页参数在部分接口标成 `string`，补丁统一归一为 `number`。
4. `did` / `Device-Id` 设备头：部分接口标成必填，但设备号由客户端初始化时统一注入，
   单接口不该要求调用方再传一次，补丁改为非必填。

## 五、后端确认过的字段语义

- `DtoDecorationInputRequest` 没有 `required_likes` / `required_comments`：
  这两个门槛属于来源活动（`decoration_activities`），不是装饰品自身的列。
  管理端创建装饰时已不再提交这两个字段。
- `DtoCertificationDto` 没有 `updated_at`，前端认证列表不再读这个字段。

## 六、删除兼容层的条件

后端把上述四类缺口全部补回后：

1. 删掉 `scripts/patch-openapi.mjs` 和 `scripts/openapi-legacy-inputs.json`；
2. `package.json` 的 `openapi` 改回 `openapi-ts`；
3. `openapi-ts.config.ts` 的 `input` 改回 `./openapi.json`；
4. 重新跑 `pnpm openapi` + `pnpm typecheck`，把前端残留的 camelCase 字段统一切到 snake_case。
