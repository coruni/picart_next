# 图片字段口径（`src/types/image.ts`）

> 后端 2026-12-02 起图片字段统一为对象（`DtoImageDto`）：
> `{ origin, large, medium, small }`，四档都是绝对地址，**没有图时下发全空串而不是 null**。
> 与 APP 侧 `lib/image.ts` 保持同一套语义，改一边要同步另一边。

## 一、三个入口

```ts
getImageUrl(image, size?)   // size: "thumb" | "small" | "medium" | "large" | "original"，默认 large
hasImage(image)             // 有没有图（看解析结果，不看对象真值）
getCoverUrl(cover, images?, size?)  // 封面优先，没有就用 images[0]
```

## 二、必须遵守的两条

### 1. 判断有没有图用 `hasImage`，别用 `if (cover)`

没有图时后端照样下发对象：`{ origin: "", large: "", medium: "", small: "" }`。
对象恒为真值，`if (cover)` 一路通过，最后拿空地址进 `ImageWithFallback`
—— 页面上多出一块空白框和占位图，而不是干净地不显示。

```tsx
// ❌ 有空图时仍然渲染
{article.cover && <ImageWithFallback src={article.cover} fill />}

// ✅
{hasImage(article.cover) && <ImageWithFallback src={article.cover} fill />}
```

样式类里同样要换，否则「有封面时的负边距」会被错误套上：

```tsx
className={cn("...", !hasImage(collection.cover) && "pt-5")}
className={cn("...", hasImage(collection.cover) && "-mt-9")}
```

### 2. 原图只认 `origin`，不回退缩略图

`getImageUrl(image, "original")` 只返回 `origin`（旧字段 `original` / `url` 兜底），
**不会**退到 `large` / `medium` / `small`。

原因：发帖 / 改帖页回填用的是 `original`，提交时又把它当原图上传。
一旦 `original` 能回退成压缩图，用户每编辑保存一次就再压一层，画质越编辑越糊。
渲染场景（卡片、详情、查看器）用 `large`，不受影响。

## 三、兜底顺序

| 请求档位 | 依次尝试 | 全都没有时 |
|---|---|---|
| `small` / `thumb` | small → thumb → medium → large | 用 `origin` |
| `medium` | medium → small → thumb → large | 用 `origin` |
| `large` | large → medium → small → thumb | 用 `origin` |
| `original` | origin（→ 旧 `original` / `url`） | 空字符串 |

`thumb` 是新接口不返回的旧字段，只存在于 `thumbnails.thumb`，保留兼容老内容。

所以四档里**任意一档有地址就有图**，不会因为 `small` 缺失显示成空图；
反过来只有 `origin` 没有缩略图时，列表会去拉原图（能显示，但费流量）。

## 四、常见落点

| 场景 | 用法 |
|---|---|
| 列表 / 卡片封面 | `getCoverUrl(cover, images, "small")` |
| 详情大图 | `getImageUrl(cover, "large")` |
| 点「查看原图」 | `getImageUrl(image, "original")` |
| 发帖 / 改帖回填 | `getImageUrl(cover, "original")` |
| SEO og:image | `getImageUrl(cover, "large")`，外层判 `hasImage` |
| 正文 `<img>` | 按 `origin`/`large`/`medium`/`small` 反查元数据，再 `getImageUrl(..., "large")` |

## 五、历史坑

| # | 问题 | 影响 | 现状 |
|---|---|---|---|
| 1 | `getImageUrl(_, "original")` 会回退到 `large` | 编辑一次糊一层 | 已修：original 只认 origin |
| 2 | `if (article.cover)` 判空 | 无图文章多出一块空白封面 | 已修：统一 `hasImage` |
| 3 | `ArticleCard` 用 `original` 比对图文去重 | original 不回退后，只有 large 的旧图解析成空串，整张被过滤掉 | 已修：改用 `large` 比对 + `hasImage` 过滤 |
| 4 | 各处手写 `cover \|\| images[0]` | 口径不一致 | 已收敛到 `getCoverUrl` |
