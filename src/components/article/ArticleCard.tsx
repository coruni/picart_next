"use client";

import { GuardedLink } from "@/components/shared/GuardedLink";
import { ImageWithFallback } from "@/components/shared/ImageWithFallback";
import { Avatar } from "@/components/ui/Avatar";
import { FollowButtonWithStatus } from "@/components/ui/FollowButtonWithStatus";
import { CertificationBadge } from "@/components/shared/CertificationBadge";
import { Link } from "@/i18n/routing";
import {
  cn,
  formatCompactNumber,
  formatRelativeTime,
  prepareRichTextHtmlForSummary,
} from "@/lib";
import { MODAL_IDS, openModal } from "@/lib/modal-helpers";
import { useUserStore } from "@/stores";
import type { ArticleDetail, ArticleList } from "@/types";
import { getImageUrl, hasImage, type ImageInfo } from "@/types/image";
import {
  ChevronUp,
  Eye,
  FileImage,
  GalleryHorizontalEnd,
  Hash,
  MessageCircleMore,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import dynamic from "next/dynamic";
import { memo, useCallback, useMemo, useState } from "react";
import { ArticleMenu } from "./ArticleMenu";
import { ReactionPanel } from "./ReactionPanel.client";

// ImageViewer 依赖 viewerjs，按需加载，避免进入信息流首包
const ImageViewer = dynamic(
  () => import("./ImageViewer").then((mod) => mod.ImageViewer),
  { ssr: false },
);

type Article = ArticleList[number] | ArticleDetail;
type ArticleCardProps = {
  article: Article;
  showFollow: boolean;
  showProfilePinLabel?: boolean;
  /** 首屏前几张卡片才需要抢占高优先级，默认懒加载 */
  priority?: boolean;
};

function VideoCover({ src, alt, ratio, priority }: {
  src: string;
  alt: string;
  ratio?: number;
  priority: boolean;
}) {
  const [naturalRatio, setNaturalRatio] = useState<number>();
  const aspectRatio = naturalRatio || ratio || 16 / 9;
  return (
    <div
      className="relative mt-3 w-full overflow-hidden rounded-xl bg-neutral-800 md:w-62/100"
      style={{
        aspectRatio,
        maxWidth: aspectRatio < 1 ? 280 * aspectRatio : undefined,
        maxHeight: aspectRatio < 1 ? 280 : undefined,
      }}
    >
      {src && (
        <ImageWithFallback
          src={src}
          alt={alt}
          fill
          quality={75}
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : "auto"}
          sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
          className="object-contain"
          onLoad={({ currentTarget: img }) => {
            if (img.naturalHeight) setNaturalRatio(img.naturalWidth / img.naturalHeight);
          }}
        />
      )}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center">
        <div className="grid size-12 place-items-center rounded-full bg-black/42 backdrop-blur-md">
          <svg width="28" height="28" viewBox="0 0 40 40" fill="white">
            <path fillRule="evenodd" d="M4.5 18 C4.5 14 4 8 5.2 4.8 Q6 2.5 8.4 3.8 L16 9 Q20 8 24 9 L31.6 3.8 Q34 2.5 34.8 4.8 C36 8 35.5 14 35.5 18 Q37 21 36.5 24.5 C35.5 32 29 36 20 36 C11 36 4.5 32 3.5 24.5 Q3 21 4.5 18 Z M15 16.1 Q15 13.7 17.2 15 L27.4 21 Q29.4 22.2 27.4 23.4 L17.2 29.4 Q15 30.7 15 28.3 Z" />
          </svg>
        </div>
      </div>
    </div>
  );
}

export const ArticleCard = memo(function ArticleCard({
  article,
  showFollow = true,
  showProfilePinLabel = false,
  priority = false,
}: ArticleCardProps) {
  const currentUser = useUserStore((state) => state.user);
  const t = useTranslations("time");
  const tArticleCard = useTranslations("articleCard");
  const tAccountInfo = useTranslations("accountInfo");
  const locale = useLocale();
  const [viewerVisible, setViewerVisible] = useState(false);
  const [viewerIndex, setViewerIndex] = useState(0);
  const isOwner =
    currentUser?.id != null &&
    article?.author?.id != null &&
    String(currentUser.id) === String(article.author.id);

  const summaryHtml =
    article.summary && typeof article.summary === "string"
      ? prepareRichTextHtmlForSummary(article.summary)
      : "";

  // Handle new image format (ImageInfo[])。去重按 large 比：origin 缺失的旧图
  // 用 original 会解析成空串，整张图被过滤掉。
  const rawImages = (article.images || []) as (string | ImageInfo)[];
  const coverCompareUrl = getImageUrl(article.cover, "large");
  const previewImages = rawImages.filter((img) => {
    if (!hasImage(img)) return false;
    return getImageUrl(img, "large") !== coverCompareUrl;
  });

  const compactNumberLabels = useMemo(
    () => ({
      thousand: tAccountInfo("numberUnits.thousand"),
      tenThousand: tAccountInfo("numberUnits.tenThousand"),
      hundredMillion: tAccountInfo("numberUnits.hundredMillion"),
      million: tAccountInfo("numberUnits.million"),
      billion: tAccountInfo("numberUnits.billion"),
    }),
    [tAccountInfo],
  );

  const openImageViewer = useCallback((index: number) => {
    setViewerIndex(index);
    setViewerVisible(true);
  }, []);

  const stopLinkNavigationEvent = useCallback(
    (e: {
      preventDefault: () => void;
      stopPropagation: () => void;
      nativeEvent: Event & { stopImmediatePropagation?: () => void };
    }) => {
      e.preventDefault();
      e.stopPropagation();
      e.nativeEvent.stopImmediatePropagation?.();
    },
    [],
  );

  const renderMediaElement = () => {
    if (article.type === "video") {
      const cover = hasImage(article.cover) ? article.cover : previewImages[0];
      const src = getImageUrl(cover, "medium");
      const image = typeof cover === "string" ? undefined : cover as ImageInfo | undefined;
      return (
        <VideoCover
          key={src}
          src={src}
          alt={article.title || "cover"}
          ratio={image?.width && image.height ? image.width / image.height : undefined}
          priority={priority}
        />
      );
    }

    // 封面字段恒是对象（没图也下发全空串），必须看解析结果
    if (hasImage(article.cover)) {
      const coverUrl = getImageUrl(article.cover, "small");

      return (
        <div
          className="mt-3 rounded-xl overflow-hidden md:w-62/100 md:min-w-56 md:min-h-32.5 relative w-full h-50"
          style={{ paddingTop: "35%" }}
        >
          <ImageWithFallback
            src={coverUrl}
            alt={article?.title || "cover"}
            fill
            quality={75}
            loading={priority ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : "auto"}
            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
            className="object-cover"
          />
          <div className="absolute bottom-2 right-2 w-6 h-4 bg-[#00000099] rounded-full flex items-center justify-center text-white">
            <FileImage size={12} strokeWidth={3} />
          </div>
        </div>
      );
    }

    if (previewImages.length === 0) return null;

    const imageCount = previewImages.length;

    if (imageCount === 1) {
      const img = previewImages[0];
      const imgUrl = typeof img === "string" ? img : getImageUrl(img, "small");
      const image = typeof img === "string" ? undefined : img;
      const aspectRatio =
        image?.width && image?.height ? image.width / image.height : 16 / 9;

      return (
        <div
          className="mt-3 rounded-xl overflow-hidden w-50/100 min-w-56 min-h-32.5 relative"
          style={{
            aspectRatio: `${aspectRatio}`,
            maxHeight: "520px",
          }}
        >
          <div
            role="button"
            tabIndex={0}
            data-guarded-link-ignore="true"
            className="absolute inset-0 cursor-zoom-in"
            onClick={(e) => {
              stopLinkNavigationEvent(e);
              openImageViewer(0);
            }}
            onKeyDown={(e) => {
              if (e.key !== "Enter" && e.key !== " ") return;
              e.preventDefault();
              e.stopPropagation();
              openImageViewer(0);
            }}
          >
            <ImageWithFallback
              src={imgUrl}
              alt={article?.title || "image"}
              fill
              quality={75}
              loading={priority ? "eager" : "lazy"}
              fetchPriority={priority ? "high" : "auto"}
              sizes="50vw"
              className="object-cover"
            />
          </div>
        </div>
      );
    }

    if (imageCount === 2) {
      return (
        <div className="mt-3 grid grid-cols-2 md:flex gap-2">
          {previewImages.slice(0, 2).map((img, idx) => {
            const imgUrl =
              typeof img === "string" ? img : getImageUrl(img, "small");
            return (
              <div
                key={`${imgUrl}-${idx}`}
                role="button"
                tabIndex={0}
                data-guarded-link-ignore="true"
                className={cn(
                  "overflow-hidden md:rounded-xl relative cursor-zoom-in aspect-square md:w-31/100 md:pt-[31%]",
                  idx === 0 && "rounded-l-xl",
                  idx === 1 && "rounded-r-xl",
                )}
                onClick={(e) => {
                  stopLinkNavigationEvent(e);
                  openImageViewer(idx);
                }}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" && e.key !== " ") return;
                  e.preventDefault();
                  e.stopPropagation();
                  openImageViewer(idx);
                }}
              >
                <ImageWithFallback
                  src={imgUrl}
                  alt={`${article?.title || "image"} ${idx + 1}`}
                  fill
                  quality={75}
                  sizes="(max-width: 768px) 50vw, 31vw"
                  className="object-cover"
                />
              </div>
            );
          })}
        </div>
      );
    }

    const displayImages = previewImages.slice(0, 3);
    const remainingCount = imageCount - 3;

    return (
      <div className="mt-3 grid grid-cols-3 md:flex gap-0.5 md:gap-2">
        {displayImages.map((img, idx) => {
          const imgUrl =
            typeof img === "string" ? img : getImageUrl(img, "small");
          return (
            <div
              key={`${imgUrl}-${idx}`}
              role="button"
              tabIndex={0}
              data-guarded-link-ignore="true"
              className={cn(
                "overflow-hidden md:rounded-xl relative cursor-zoom-in aspect-square md:w-1/5 md:pt-[20%]",
                idx === 0 && "rounded-l-xl ",
                idx === 2 && "rounded-r-xl",
              )}
              onClick={(e) => {
                stopLinkNavigationEvent(e);
                openImageViewer(idx);
              }}
              onKeyDown={(e) => {
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                e.stopPropagation();
                openImageViewer(idx);
              }}
            >
              <ImageWithFallback
                src={imgUrl}
                alt={`${article?.title || "image"} ${idx + 1}`}
                fill
                quality={75}
                sizes="(max-width: 768px) 33vw, 20vw"
                className="object-cover"
              />
              {idx === 2 && remainingCount > 0 && (
                <div className="absolute bg-black/60 flex items-center justify-center bottom-2 right-2 rounded-full px-2 gap-1 text-white text-sm leading-3.5">
                  <GalleryHorizontalEnd size={12} strokeWidth={3} />
                  <span>+{remainingCount}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  // Prepare viewer URLs (original size for full view)

  return (
    <article className="p-4 md:p-6 border-border border-b">
      <div className="flex items-center">
        <div className="flex items-center flex-1 cursor-pointer">
          <Link
            href={`/account/${article?.author?.id}`}
            className="shrink-0 flex items-center"
          >
            <Avatar
              className={cn("size-10 md:size-12")}
              url={article.author?.avatar}
              frameUrl={
                article.author?.equipped_decorations?.AVATAR_FRAME?.image_url
              }
            />
          </Link>
          <div className="ml-3 flex flex-col flex-1">
            <Link
              href={`/account/${article?.author?.id}`}
              className=" flex items-center leading-5 space-x-1"
            >
              <span
                className={cn(
                  "font-bold hover:text-primary",
                  article?.author?.is_member,
                )}
              >
                {
                  (article?.author?.nickname ||
                    article?.author?.username) as string
                }
              </span>
              {article?.author?.certification && (
                <CertificationBadge
                  certification={article.author.certification}
                />
              )}
              {article?.author?.equipped_decorations?.ACHIEVEMENT_BADGE && (
                <span
                  className="relative size-4 cursor-pointer "
                  data-auto-translate-content
                  data-guarded-link-ignore="true"
                  onClick={(e) => {
                    stopLinkNavigationEvent(e);
                    openModal(MODAL_IDS.ACHIEVEMENT_BADGE, {
                      achievementId:
                        article.author?.equipped_decorations?.ACHIEVEMENT_BADGE
                          ?.id,
                    });
                  }}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" && e.key !== " ") return;
                    stopLinkNavigationEvent(e);
                    openModal(MODAL_IDS.ACHIEVEMENT_BADGE, {
                      achievementId:
                        article.author?.equipped_decorations?.ACHIEVEMENT_BADGE
                          ?.id,
                    });
                  }}
                  role="button"
                  tabIndex={0}
                >
                  <ImageWithFallback
                    src={
                      article.author?.equipped_decorations?.ACHIEVEMENT_BADGE
                        ?.image_url
                    }
                    alt={
                      article?.author?.equipped_decorations?.ACHIEVEMENT_BADGE
                        ?.name ?? ""
                    }
                    title={
                      article?.author?.equipped_decorations?.ACHIEVEMENT_BADGE
                        ?.name
                    }
                    fill
                    className="object-cover"
                  />
                </span>
              )}
            </Link>
            <div className="mt-1 leading-4">
              <span className="text-xs text-secondary ">
                {formatRelativeTime(article.created_at!, t, locale)} {" - "}
                {article?.category?.name}
                {isOwner && article.status === "PENDING" && (
                  <span className="ml-2 text-amber-600">{tArticleCard("pendingReview")}</span>
                )}
              </span>
            </div>
          </div>
          {showFollow && !isOwner && (
            <div className="ml-3 flex items-center w-auto">
              <FollowButtonWithStatus
                author={article.author}
                className="min-w-22"
              />
            </div>
          )}
        </div>
        <div className="ml-2">
          <ArticleMenu
            articleId={String(article.id)}
            authorId={String(article?.author?.id || "")}
            articleType={article?.type}
            isOwner={isOwner}
            isFeatured={Boolean(article?.is_featured)}
            isPinnedOnProfile={Boolean(article?.is_pinned_on_profile)}
          />
        </div>
      </div>

      <section>
        <GuardedLink href={`/article/${article.id}`} prefetch={false}>
          <h3
            data-auto-translate-content
            className="mt-2 font-bold hover:text-primary cursor-pointer wrap-break-word leading-8"
          >
            {showProfilePinLabel && Boolean(article?.is_pinned_on_profile) && (
              <span
                aria-label="is_pinned_on_profile"
                className="mr-1 inline-flex items-center gap-0.5 rounded-md bg-[#5FD6C8] px-1 py-1 text-xs font-semibold leading-none text-white align-middle"
              >
                <ChevronUp size={12} />
                {tArticleCard("pinned")}
              </span>
            )}
            {article.is_featured && (
              <span
                aria-label="is_featured"
                className="mr-1 inline-flex rounded-md bg-primary px-1 py-1 text-xs font-semibold leading-none text-white align-middle"
              >
                {tArticleCard("featured")}
              </span>
            )}

            <span>{article?.title}</span>
          </h3>

          {summaryHtml && (
            <p
              data-auto-translate-content
              className="article-summary-html mt-1 px-0! text-secondary text-sm leading-5 line-clamp-2 overflow-hidden cursor-pointer"
              dangerouslySetInnerHTML={{ __html: summaryHtml }}
            />
          )}
          {renderMediaElement()}
        </GuardedLink>
      </section>

      {(article.tags?.length ?? 0) > 0 && (
        <div
          data-auto-translate-content
          className="mt-2 flex items-center flex-wrap gap-2"
        >
          {article.tags?.map((tag) => (
            <Link
              href={`/topic/${tag?.id}`}
              className="flex space-x-0.5 items-center text-sm text-primary hover:opacity-80 cursor-pointer"
              key={tag.id}
            >
              <Hash size={14} strokeWidth={2} />
              <span>{tag?.name}</span>
            </Link>
          ))}
        </div>
      )}

      <div className="mt-4 flex items-center text-secondary text-sm">
        <div className="flex items-center flex-1">
          <Eye size={20} />
          <span className="ml-2 text-xs">
            {formatCompactNumber(article.views, {
              locale,
              labels: compactNumberLabels,
            })}
          </span>
        </div>
        <div className="ml-2 w-20 flex items-center justify-end">
          <div className="flex items-center">
            <MessageCircleMore size={20} />
            <span className="ml-2 text-xs">
              {formatCompactNumber(article.comment_count, {
                locale,
                labels: compactNumberLabels,
              })}
            </span>
          </div>
        </div>
        <div className="ml-6 flex items-center justify-end">
          <ReactionPanel
            showReaction={true}
            articleId={article.id!}
            reactionStats={article.reaction_stats!}
            userReaction={
              "userReaction" in article
                ? (article as { userReaction?: string }).userReaction
                : undefined
            }
          />
        </div>
      </div>

      {viewerVisible && previewImages.length > 0 && (
        <ImageViewer
          article={article}
          images={previewImages}
          initialIndex={viewerIndex}
          visible={viewerVisible}
          onClose={() => setViewerVisible(false)}
        />
      )}
    </article>
  );
});
