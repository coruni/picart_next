/**
 * 图片缩略图信息
 */
export interface ImageThumbnails {
  thumb: string;
  small: string;
  medium: string;
  large: string;
}

/**
 * 图片信息对象
 */
export interface ImageInfo {
  origin?: string;
  large?: string;
  medium?: string;
  small?: string;
  url?: string;
  width?: number;
  height?: number;
  size?: number;
  original?: string;
  thumbnails?: Partial<ImageThumbnails>;
}

/**
 * 图片尺寸类型
 */
export type ImageSize = "thumb" | "small" | "medium" | "large" | "original";

/**
 * 根据容器宽度选择合适的图片尺寸
 * 注意：thumb 固定为 200px，其他尺寸使用常见响应式断点
 * @param width - 容器宽度（像素）
 * @returns 推荐的图片尺寸类型
 */
export function selectImageSizeByWidth(width: number): ImageSize {
  if (width <= 200) return "thumb";
  if (width <= 480) return "small";
  if (width <= 768) return "medium";
  if (width <= 1200) return "large";
  return "large";
}

/**
 * 根据设备像素比和容器宽度选择图片尺寸
 * 注意：thumb 固定为 200px，其他尺寸使用常见响应式断点
 * @param width - 容器宽度（像素）
 * @param dpr - 设备像素比（默认为1）
 * @returns 推荐的图片尺寸类型
 */
export function selectImageSizeForDisplay(
  width: number,
  dpr: number = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1,
): ImageSize {
  const adjustedWidth = width * dpr;

  if (adjustedWidth <= 300) return "thumb";
  if (adjustedWidth <= 720) return "small";
  if (adjustedWidth <= 1152) return "medium";
  if (adjustedWidth <= 1800) return "large";
  return "large";
}

/**
 * 每档的兜底顺序：先按自己要的档位，缺失时找邻近尺寸，最后才用原图 origin。
 * 只要任意一档有地址就有图，不会因为 small 缺失就显示成空图。
 * thumb 是旧字段，新接口已不返回，留在这里兼容老内容。
 */
const SIZE_FALLBACKS: Record<ImageSize, readonly ImageSize[]> = {
  thumb: ["small", "thumb", "medium", "large"],
  small: ["small", "thumb", "medium", "large"],
  medium: ["medium", "small", "thumb", "large"],
  large: ["large", "medium", "small", "thumb"],
  original: [],
};

/** 取某一档的地址：新接口是平铺字段，旧内容和本地上传结果仍可能只带 thumbnails */
function readSize(image: ImageInfo, key: ImageSize): string | undefined {
  if (key === "original") return image.origin || image.original || image.url;
  if (key === "thumb") return image.thumbnails?.thumb;
  return image[key] || image.thumbnails?.[key];
}

/**
 * 获取图片URL，支持选择尺寸
 * @param image - 图片信息对象
 * @param size - 需要的图片尺寸
 * @returns 图片URL
 */
export function getImageUrl(
  image: ImageInfo | string | null | undefined,
  size: ImageSize = "large",
): string {
  // 不存在直接返回空
  if (!image) return "";
  // 如果是字符串（旧格式或兜底），直接返回
  if (typeof image === "string") {
    return image;
  }

  const original = image.origin || image.original || image.url || "";

  // 原图只认 origin（旧字段 original / url 兜底）。不能回退到 large/small ——
  // 编辑页回填会把压缩图当成原图重新提交，每编辑一次更糊一层。
  if (size === "original") return original;

  // 每档的兜底顺序：先按自己要的档位，缺失时找邻近尺寸，最后才用原图。
  // 只要任意一档有地址就有图，不会因为 small 缺失就显示成空图。
  for (const key of SIZE_FALLBACKS[size]) {
    const url = readSize(image, key);
    if (url) return url;
  }

  return original;
}

/**
 * 是否真的有图。后端没有图时照旧下发对象（`{ origin: "", large: "", ... }`），
 * 对象恒为真值 —— 只判 `if (cover)` 会一路通过，最后拿空地址渲染成一块空白。
 * 判断有没有图只能看解析结果。
 */
export function hasImage(image: ImageInfo | string | null | undefined): boolean {
  return getImageUrl(image, "small") !== "";
}

/**
 * 卡片封面：优先文章的 cover，没有（含全空串的图片对象）就用 images[0]。
 * @param cover - 封面
 * @param images - 图集
 * @param size - 需要的图片尺寸
 */
export function getCoverUrl(
  cover: ImageInfo | string | null | undefined,
  images?: readonly (ImageInfo | string)[] | null,
  size: ImageSize = "small",
): string {
  return getImageUrl(cover, size) || getImageUrl(images?.[0], size);
}

/**
 * 处理图片数组，转换为URL数组（用于兼容旧组件）
 * @param images - 图片信息数组
 * @param size - 需要的图片尺寸
 * @returns URL字符串数组
 */
export function getImageUrls(
  images: (ImageInfo | string)[] | undefined,
  size: ImageSize = "large",
): string[] {
  if (!images || !Array.isArray(images)) return [];

  return images.map((img) => getImageUrl(img, size));
}

/**
 * 获取图片画廊用的URLs（小尺寸用于缩略图，大尺寸用于主图）
 * @param images - 图片信息数组
 * @returns 包含缩略图和原图URL的对象
 */
export function getImageGalleryUrls(
  images: (ImageInfo | string)[] | undefined,
): {
  thumbnails: string[];
  originals: string[];
} {
  if (!images || !Array.isArray(images)) {
    return { thumbnails: [], originals: [] };
  }

  return {
    thumbnails: images.map((img) => getImageUrl(img, "small")),
    originals: images.map((img) => getImageUrl(img, "large")),
  };
}

/**
 * 获取评论图片用的URLs（小尺寸）
 * @param images - 图片信息数组
 * @returns URL字符串数组
 */
export function getCommentImageUrls(
  images: (ImageInfo | string)[] | undefined,
): string[] {
  return getImageUrls(images, "small");
}

/**
 * 获取文章卡片预览用的URLs（中等尺寸）
 * @param images - 图片信息数组
 * @returns URL字符串数组
 */
export function getArticleCardImageUrls(
  images: (ImageInfo | string)[] | undefined,
): string[] {
  return getImageUrls(images, "small");
}
