"use client";

import { useManualHtmlTranslate } from "@/hooks/useManualHtmlTranslate";
import { Link } from "@/i18n/routing";
import {
  cn,
  formatCompactNumber,
  formatRelativeTime,
  prepareCommentHtmlForDisplay,
} from "@/lib";
import { MODAL_IDS, openLoginDialog, openModal } from "@/lib/modal-helpers";
import { useUserStore } from "@/stores";
import { CommentList } from "@/types";
import { getImageUrls, type ImageInfo } from "@/types/image";
import {
  Crown,
  Image as ImageIcon,
  Languages,
  LoaderCircle,
  MessageCircleMore,
  ThumbsUp,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { memo, useCallback, useMemo } from "react";
import { GuardedLink } from "../shared";
import { CertificationBadge } from "../shared/CertificationBadge";
import { ImageWithFallback } from "../shared/ImageWithFallback";
import { Avatar } from "../ui/Avatar";
import { CommentEditor } from "./CommentEditor";
import { CommentImageGallery } from "./CommentImageGallery";
export type CommentReply = NonNullable<CommentList[number]["replies"]>[number];

type CommentReplyItemProps = {
  articleId: string;
  articleAuthorId?: string | number;
  rootCommentId: string;
  reply: CommentReply & { images?: (string | ImageInfo)[] };
  isReplyEditorOpen: boolean;
  onToggleReplyEditor: (parentId: string | undefined) => void;
  onToggleLike: (commentId: string | undefined) => void | Promise<void>;
  onReplySubmitted: () => void | Promise<void>;
  onOpenImageViewer: (
    images: string[],
    index?: number,
    zIndexClassName?: string,
  ) => void;
  onOpenModal?: (reply: CommentReply) => void;
  onReplyClick?: (commentId: number) => void;
  imageDisplayMode?: "link" | "gallery";
  showTranslateButton?: boolean;
  avatarClassName?: string;
  compact?: boolean;
  showBubble?: boolean;
};

export const CommentReplyItem = memo(function CommentReplyItem({
  articleId,
  articleAuthorId,
  rootCommentId,
  reply,
  isReplyEditorOpen,
  onToggleReplyEditor,
  onToggleLike,
  onReplySubmitted,
  onOpenImageViewer,
  onOpenModal,
  onReplyClick,
  imageDisplayMode = "link",
  showTranslateButton = false,
  avatarClassName = "size-5",
  compact = false,
  showBubble = false,
}: CommentReplyItemProps) {
  const tComment = useTranslations("commentList");
  const tAccountInfo = useTranslations("accountInfo");
  const tTime = useTranslations("time");
  const locale = useLocale();
  const isAuthenticated = useUserStore((state) => state.isAuthenticated);

  // 使用 useMemo 缓存翻译和计算结果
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

  const replyTarget = useMemo(() => {
    if (reply.parent && reply.parent.id !== rootCommentId) {
      return {
        id: reply.parent.author?.id,
        name: reply.parent.author?.nickname || reply.parent.author?.username,
      };
    }
    return null;
  }, [reply.parent, rootCommentId]);

  // 回复作者认证信息（生成的类型未声明该字段，运行时可能返回 certification）
  const replyAuthorCertification = useMemo(
    () =>
      (reply.author as { certification?: { type?: string } | null })
        .certification,
    [reply.author],
  );

  // 缓存内容处理结果
  const replyContentHtml = useMemo(
    () => prepareCommentHtmlForDisplay(reply.content || ""),
    [reply.content],
  );
  const {
    displayHtml,
    isTranslated,
    isTranslating,
    renderKey,
    shouldAutoTranslate,
    toggleTranslate,
    contentMatchesLocale,
  } = useManualHtmlTranslate({
    html: replyContentHtml,
    resetKey: `${reply.id}-${reply.content}`,
  });

  const handleItemClick = useCallback(() => {
    onOpenModal?.(reply);
  }, [onOpenModal, reply]);

  const handleToggleTranslate = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      event.stopPropagation();
      void toggleTranslate();
    },
    [toggleTranslate],
  );

  const handleOpenReplyEditor = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      event.stopPropagation();

      if (!isAuthenticated) {
        openLoginDialog();
        return;
      }

      // 如果提供了外部 onReplyClick，优先使用它（用于在 Dialog 中打开回复）
      if (onReplyClick) {
        onReplyClick(Number(reply.id ?? 0));
        return;
      }
      onToggleReplyEditor(reply.id);
    },
    [onReplyClick, onToggleReplyEditor, reply.id, isAuthenticated],
  );

  const handleToggleLike = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      event.stopPropagation();

      if (!isAuthenticated) {
        openLoginDialog();
        return;
      }

      void onToggleLike(reply.id);
    },
    [onToggleLike, reply.id, isAuthenticated],
  );

  const handleOpenImageViewer = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      event.stopPropagation();
      const imageUrls = getImageUrls(reply.images || [], "original");
      onOpenImageViewer(imageUrls, 0);
    },
    [onOpenImageViewer, reply.images],
  );

  return (
    <section
      key={reply.id}
      className={cn("relative z-0", onOpenModal && "cursor-pointer")}
      onClick={handleItemClick}
    >
      <div>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <GuardedLink
              href={`/account/${reply.author?.id}`}
              onClick={(e) => e.stopPropagation()}
            >
              <Avatar
                url={reply.author?.avatar}
                className={cn(avatarClassName, "shrink-0")}
              />
            </GuardedLink>
            <div className="text-foreground space-x-1 flex items-center">
              <span className={cn(reply.author?.isMember, "font-semibold")}>
                {reply.author?.nickname || reply.author?.username}
              </span>

              {replyAuthorCertification && (
                <CertificationBadge certification={replyAuthorCertification} />
              )}

              {reply.author?.equipped_decorations?.ACHIEVEMENT_BADGE && (
                <span className="relative size-4 inline-flex items-center justify-center">
                  <ImageWithFallback
                    src={
                      reply.author.equipped_decorations.ACHIEVEMENT_BADGE
                        .image_url ?? ""
                    }
                    alt={
                      reply.author.equipped_decorations.ACHIEVEMENT_BADGE.name ?? ""
                    }
                    title={
                      reply.author.equipped_decorations.ACHIEVEMENT_BADGE.name ?? ""
                    }
                    width={16}
                    height={16}
                    className="object-contain size-4"
                    wrapperClassName="size-4"
                  />
                </span>
              )}

              {articleAuthorId &&
                String(reply.author?.id) === String(articleAuthorId) && (
                  <span
                    className="truncate leading-3 inline-flex items-center gap-1 px-1 py-0.5 text-xs border border-[#12adb3] rounded-full text-[#12adb3]"
                    title={tComment("originalPoster")}
                  >
                    <Crown size={12} className="-rotate-45" />
                    {tComment("originalPoster")}
                  </span>
                )}
            </div>
          </div>
          {showTranslateButton && !contentMatchesLocale ? (
            <button
              type="button"
              title={tComment("translate")}
              className={cn(
                "flex size-7 cursor-pointer items-center justify-center rounded-lg p-1 text-secondary transition hover:bg-muted hover:text-primary",
                isTranslated && "bg-muted text-primary",
                isTranslating && "pointer-events-none opacity-70",
              )}
              onClick={handleToggleTranslate}
            >
              {isTranslating ? (
                <LoaderCircle size={16} className="animate-spin" />
              ) : (
                <Languages size={18} />
              )}
            </button>
          ) : null}
        </div>
        <div className={cn("text-sm", compact ? "mt-1" : "mt-1.5")}>
          {replyTarget?.id && replyTarget.name ? (
            <div className="whitespace-pre-wrap text-sm py-1">
              <div className="text-secondary">
                <span>{tComment("replyToPrefix")}</span>{" "}
                <Link
                  href={`/account/${replyTarget.id}`}
                  className="font-medium text-primary hover:opacity-80"
                  onClick={(event) => event.stopPropagation()}
                >
                  {replyTarget.name}
                </Link>
                <span>{tComment("replyToSuffix")}</span>
              </div>
              {showBubble &&
              reply.author?.equipped_decorations?.COMMENT_BUBBLE ? (
                <div className="relative mt-5 inline-block max-w-full">
                  {reply.author.equipped_decorations.COMMENT_BUBBLE.image_url && (
                    <div className="absolute -top-5 right-0 w-40 h-10 overflow-hidden cursor-pointer">
                      <ImageWithFallback
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          openModal(MODAL_IDS.COMMENT_BUBBLE, {
                            commentBubbleId:
                              reply.author?.equipped_decorations?.COMMENT_BUBBLE
                                ?.id,
                          });
                        }}
                        src={
                          reply.author.equipped_decorations.COMMENT_BUBBLE
                            .image_url ?? ""
                        }
                        alt={
                          reply.author.equipped_decorations.COMMENT_BUBBLE.name ?? ""
                        }
                        fill
                        className="object-contain object-right"
                      />
                    </div>
                  )}
                  <div
                    className="min-w-40 p-4 pt-6 rounded-lg text-sm wrap-break-word"
                    style={{
                      backgroundColor:
                        reply.author?.equipped_decorations?.COMMENT_BUBBLE
                          ?.bubble_color || "",
                    }}
                  >
                    <span
                      key={renderKey}
                      className="whitespace-pre-wrap text-sm wrap-break-word"
                      {...(shouldAutoTranslate
                        ? { "data-auto-translate-comment": true }
                        : {})}
                      dangerouslySetInnerHTML={{
                        __html: displayHtml,
                      }}
                    />
                  </div>
                </div>
              ) : (
                <div
                  key={renderKey}
                  className="whitespace-pre-wrap text-sm py-1"
                  {...(shouldAutoTranslate
                    ? { "data-auto-translate-comment": true }
                    : {})}
                  dangerouslySetInnerHTML={{
                    __html: displayHtml,
                  }}
                />
              )}
            </div>
          ) : (
            <div>
              {showBubble &&
              reply.author?.equipped_decorations?.COMMENT_BUBBLE ? (
                <div className="relative mt-5 inline-block max-w-full">
                  {reply.author.equipped_decorations.COMMENT_BUBBLE.image_url && (
                    <div className="absolute -top-5 right-0 w-40 h-10 overflow-hidden cursor-pointer">
                      <ImageWithFallback
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          openModal(MODAL_IDS.COMMENT_BUBBLE, {
                            commentBubbleId:
                              reply.author?.equipped_decorations?.COMMENT_BUBBLE
                                ?.id,
                          });
                        }}
                        src={
                          reply.author.equipped_decorations.COMMENT_BUBBLE
                            .image_url ?? ""
                        }
                        alt={
                          reply.author.equipped_decorations.COMMENT_BUBBLE.name ?? ""
                        }
                        fill
                        className="object-contain object-right"
                      />
                    </div>
                  )}
                  <div
                    className="min-w-40 p-4 pt-6 rounded-lg text-sm wrap-break-word"
                    style={{
                      backgroundColor:
                        reply.author?.equipped_decorations?.COMMENT_BUBBLE
                          ?.bubble_color || "",
                    }}
                  >
                    <div
                      key={renderKey}
                      className="whitespace-pre-wrap text-sm wrap-break-word"
                      {...(shouldAutoTranslate
                        ? { "data-auto-translate-comment": true }
                        : {})}
                      dangerouslySetInnerHTML={{
                        __html: displayHtml,
                      }}
                    />
                  </div>
                </div>
              ) : (
                <div
                  key={renderKey}
                  className="whitespace-pre-wrap text-sm py-1"
                  {...(shouldAutoTranslate
                    ? { "data-auto-translate-comment": true }
                    : {})}
                  dangerouslySetInnerHTML={{
                    __html: displayHtml,
                  }}
                />
              )}
            </div>
          )}
          {reply.images?.length && imageDisplayMode === "gallery" ? (
            <CommentImageGallery
              images={reply.images}
              imageAltPrefix={`Comment reply image ${reply.id}`}
              className="mt-3"
              contentOffset={false}
              onOpenImageViewer={(images, index) =>
                onOpenImageViewer(images, index)
              }
              compact={compact}
            />
          ) : null}
          {reply.images?.length && imageDisplayMode === "link" ? (
            <button
              type="button"
              className="mt-2 inline-flex cursor-pointer items-center gap-1.5 text-sm text-primary hover:opacity-80"
              onClick={handleOpenImageViewer}
            >
              <ImageIcon className="size-4" />
              <span>{tComment("viewImages")}</span>
            </button>
          ) : null}
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between text-secondary text-sm">
        <span className="text-xs">
          {formatRelativeTime(reply?.created_at, tTime)}
        </span>
        <div className="flex items-center space-x-4">
          <button
            type="button"
            className={cn(
              "flex items-center space-x-1 focus:outline-0 focus:border-0 border-0 outline-0",
              "cursor-pointer  hover:text-primary",
            )}
            onClick={handleOpenReplyEditor}
          >
            <MessageCircleMore size={20} />
            <span className="text-xs">{tComment("reply")}</span>
          </button>
          <button
            type="button"
            className={cn(
              "flex items-center space-x-1 focus:outline-0 focus:border-0 border-0 outline-0",
              "cursor-pointer hover:text-primary",
              reply.is_liked && "text-primary",
            )}
            onClick={handleToggleLike}
          >
            <ThumbsUp size={20} />
            <span className="text-xs">
              {formatCompactNumber(reply?.likes, {
                locale,
                labels: compactNumberLabels,
              })}
            </span>
          </button>
        </div>
      </div>
      {isReplyEditorOpen ? (
        <CommentEditor
          articleId={articleId}
          parentId={reply.id}
          className="px-0! pt-4"
          onSubmitted={onReplySubmitted}
        />
      ) : null}
    </section>
  );
});
