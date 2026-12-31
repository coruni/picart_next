"use client";

import { ImageWithFallback } from "@/components/shared/ImageWithFallback";
import { prepareRichTextHtmlForDisplay } from "@/lib";
import { ArticleDetail, ArticleList } from "@/types";
import { getImageUrl, type ImageInfo } from "@/types/image";
import { useLocale } from "next-intl";
import dynamic from "next/dynamic";
import { parse } from "node-html-parser";
import {
    createElement,
    Fragment,
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
    type CSSProperties,
    type ReactNode,
} from "react";
import { ImageViewer } from "./ImageViewer";

// ArtPlayer 体积较大，只有正文里真的出现直链视频时才加载
const EmbedVideoPlayer = dynamic(
  () =>
    import("./EmbedVideoPlayer.client").then((mod) => mod.EmbedVideoPlayer),
  { ssr: false },
);
type Article = ArticleList[number] | ArticleDetail;
type ArticleRichContentProps = {
  html: string;
  article?: Article;
};

interface ParseResult {
  content: ReactNode;
  images: (string | ImageInfo)[];
}

function parseInlineStyleToReactObject(styleValue: string): CSSProperties {
  const styleObject: Record<string, string> = {};

  styleValue
    .split(";")
    .map((item) => item.trim())
    .filter(Boolean)
    .forEach((declaration) => {
      const separatorIndex = declaration.indexOf(":");
      if (separatorIndex <= 0) return;

      const cssProperty = declaration.slice(0, separatorIndex).trim();
      const cssValue = declaration.slice(separatorIndex + 1).trim();
      if (!cssProperty || !cssValue) return;

      const reactProperty = cssProperty.replace(/-([a-z])/g, (_, c: string) =>
        c.toUpperCase(),
      );
      styleObject[reactProperty] = cssValue;
    });

  return styleObject as CSSProperties;
}

// SVG 属性在 React 里必须用 camelCase（viewBox / strokeWidth ...），
// node-html-parser 解析出来的是全小写，直接透传会被 React 丢弃，
// 结果就是内联卡片里的图标（浏览量、封面占位、默认头像）全部渲染成空标签。
const SVG_ATTRIBUTE_NAMES: Record<string, string> = {
  viewbox: "viewBox",
  preserveaspectratio: "preserveAspectRatio",
  "stroke-width": "strokeWidth",
  "stroke-linecap": "strokeLinecap",
  "stroke-linejoin": "strokeLinejoin",
  "stroke-dasharray": "strokeDasharray",
  "stroke-dashoffset": "strokeDashoffset",
  "stroke-opacity": "strokeOpacity",
  "fill-rule": "fillRule",
  "fill-opacity": "fillOpacity",
  "clip-rule": "clipRule",
  "clip-path": "clipPath",
  "font-size": "fontSize",
  "text-anchor": "textAnchor",
};

const SVG_PLAIN_ATTRIBUTES = new Set([
  "fill",
  "stroke",
  "d",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "x",
  "y",
  "x1",
  "y1",
  "x2",
  "y2",
  "points",
  "width",
  "height",
  "opacity",
  "xmlns",
]);

const SVG_TAGS = new Set([
  "svg",
  "path",
  "circle",
  "rect",
  "polyline",
  "line",
  "polygon",
  "g",
]);

function toSvgPropName(name: string): string | null {
  if (SVG_ATTRIBUTE_NAMES[name]) return SVG_ATTRIBUTE_NAMES[name];
  if (SVG_PLAIN_ATTRIBUTES.has(name)) return name;
  return null;
}

// 将HTML字符串转换为React元素，将img.ql-image替换为ImageWithFallback
function parseHtmlToReact(html: string, metadata: (string | ImageInfo)[] = []): ParseResult {
  const root = parse(html);
  const images: (string | ImageInfo)[] = [];

  function convertNode(node: any, depth = 0): ReactNode {
    if (node.nodeType === 3) {
      // 文本节点
      return node.text;
    }

    if (node.nodeType !== 1) {
      return null;
    }

    const tagName = node.tagName?.toLowerCase();
    if (!tagName) return null;

    // key 必须是 SSR / CSR 两次渲染都一致的稳定值。
    // 之前用 Math.random() 会让服务端与客户端算出不同的 key，
    // 导致 React 判定整棵 HTML 树水合失败并回退为客户端重渲染。
    // range[0] 是节点在源码中的偏移量，同一份 HTML 解析结果恒定。
    const props: Record<string, unknown> = {
      key: `${tagName}-${depth}-${node.range?.[0] ?? 0}`,
    };
    const attributes = node.attributes || {};

    for (const [key, value] of Object.entries(attributes)) {
      if (key === "class") {
        props.className = value;
      } else if (key === "style") {
        props.style = parseInlineStyleToReactObject(String(value));
      } else if (key.startsWith("data-")) {
        props[key] = value;
      } else if (
        key === "id" ||
        key === "src" ||
        key === "alt" ||
        key === "title" ||
        key === "href" ||
        key === "target" ||
        key === "rel"
      ) {
        props[key] = value;
      } else if (
        tagName === "video" &&
        (key === "controls" || key === "preload" || key === "playsinline")
      ) {
        // 直链视频需要保留播放器控制属性
        props[key] = key === "controls" || key === "playsinline" ? true : value;
      } else if (SVG_TAGS.has(tagName)) {
        // 内联卡片等处的图标是内联 SVG，属性丢了就只剩空标签
        const svgPropName = toSvgPropName(key.toLowerCase());
        if (svgPropName) {
          props[svgPropName] = value;
        }
      }
    }

    if (node.classList?.contains("inline-article-cover")) {
      const src = node.querySelector("img")?.getAttribute("src")?.trim() || "";
      return createElement(
        "div",
        { key: props.key as string, className: "inline-article-cover" },
        createElement(ImageWithFallback, {
          key: src,
          src,
          alt: "",
          fill: true,
          sizes: "80px",
          className: "object-cover",
        }),
      );
    }

    // 处理图片：将img.ql-image替换为ImageWithFallback
    if (
      tagName === "img" &&
      node.classList?.contains("ql-image") &&
      !node.classList?.contains("ql-emoji-embed__img")
    ) {
      const src = node.getAttribute("src") || "";
      const alt = node.getAttribute("alt") || "";
      const className = node.getAttribute("class") || "";
      const index = images.length;

      // 记录图片信息用于viewer
      const image = metadata.find((item) => {
        if (typeof item === "string") return item === src;
        return [item.origin, item.original, item.url, item.large, item.medium, item.small,
          ...Object.values(item.thumbnails || {})].includes(src);
      }) || src;
      images.push(image);

      return createElement(ImageWithFallback, {
        key: `img-${src}-${index}`,
        src: getImageUrl(image, "large"),
        alt,
        className,
        lazy: index > 0,
        loadingHeight: 240,
        unoptimized: true,
        style: { maxWidth: "100%", height: "auto",width: "100%" },
        wrapperClassName: "ql-image-wrapper-inner", // 标记内部wrapper
      });
    }

    // 处理直链视频：用独立的内嵌视频组件（EmbedVideoPlayer）替换 ql-video-container 容器，
    // 直链视频（.mp4/.webm 等）使用 ArtPlayer 播放器，而非 iframe 嵌入。
    // 注意：不复用 VideoPlayer（article.type === "video" 文章头部专用），
    // 内嵌场景使用精简配置，避免完整播放器配置水土不服。
    if (
      tagName === "div" &&
      node.classList?.contains("ql-video-container")
    ) {
      const directVideo = node.querySelector?.("video.ql-video-direct");
      if (directVideo) {
        const src = directVideo.getAttribute("src") || "";
        const poster = directVideo.getAttribute("poster") || undefined;
        const videoId = `video-${src}-${depth}`;
        if (src) {
          return createElement(EmbedVideoPlayer, {
            key: videoId,
            videoUrl: src,
            cover: poster,
          });
        }
      }
    }

    // 递归处理子节点
    const children = node.childNodes
      ?.map((child: any, i: number) => convertNode(child, depth + 1 + i))
      .filter(Boolean);

    // 处理 ql-image-wrapper：如果子内容也包含 ql-image-wrapper，则不创建当前层（避免嵌套）
    if (tagName === "div" && node.classList?.contains("ql-image-wrapper")) {
      // 检查子内容是否包含 ql-image-wrapper
      const hasNestedWrapper = children?.some((child: any) =>
        child?.props?.className?.includes("ql-image-wrapper"),
      );
      if (hasNestedWrapper) {
        // 直接返回子内容，不创建额外的 wrapper
        return children.length === 1
          ? children[0]
          : createElement("div", { key: `merged-${depth}` }, ...children);
      }
      // 保留一层 wrapper
      return createElement(
        "div",
        { key: `wrapper-${depth}`, className: "ql-image-wrapper" },
        ...children,
      );
    }

    // 创建元素
    if (tagName === "body" || tagName === "html") {
      return createElement("div", props, ...children);
    }

    return createElement(tagName, props, ...children);
  }

  const result = root.childNodes
    ?.map((node: any, i: number) => convertNode(node, i))
    .filter(Boolean);

  // 直接返回子元素数组，避免创建额外的 div 包裹层
  const content =
    result?.length === 1 ? result[0] : createElement(Fragment, {}, ...result);

  return { content, images };
}

export function ArticleRichContent({ html, article }: ArticleRichContentProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [viewerVisible, setViewerVisible] = useState(false);
  const [images, setImages] = useState<(string | ImageInfo)[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const locale = useLocale();

  const safeHtml = useMemo(() => {
    return prepareRichTextHtmlForDisplay(html, locale);
  }, [html, locale]);

  // 解析HTML并收集图片信息
  const { content: parsedContent, images: parsedImages } = useMemo(() => {
    return parseHtmlToReact(safeHtml, article?.images);
  }, [safeHtml, article?.images]);

  // 同步图片列表到state（用于viewer）
  useEffect(() => {
    setImages(parsedImages);
  }, [parsedImages]);

  const handleCloseViewer = useCallback(() => {
    setViewerVisible(false);
  }, []);

  // 点击图片打开viewer
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;

      // 查找被点击的图片
      const image = target.closest("img.ql-image") as HTMLImageElement | null;
      if (!image) return;
      if (image.classList.contains("ql-emoji-embed__img")) return;

      // 计算索引
      const allImages = container.querySelectorAll<HTMLImageElement>(
        "img.ql-image:not(.ql-emoji-embed__img)",
      );
      const index = Array.from(allImages).indexOf(image);

      setActiveIndex(index >= 0 ? index : 0);
      setViewerVisible(true);
    };

    container.addEventListener("click", handleClick);
    return () => {
      container.removeEventListener("click", handleClick);
    };
  }, []);

  return (
    <>
      <div
        ref={containerRef}
        className="ql-editor px-0! *:cursor-auto! [&_.ql-image]:cursor-zoom-in"
      >
        {parsedContent}
      </div>
      {viewerVisible && images.length > 0 && (
        <ImageViewer
          images={images}
          article={article}
          enableSidePanel={true}
          initialIndex={activeIndex}
          visible={viewerVisible}
          onClose={handleCloseViewer}
        />
      )}
    </>
  );
}
