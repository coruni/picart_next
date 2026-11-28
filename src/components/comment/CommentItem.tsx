"use client";

import {
  commentControllerLike,
  commentControllerRemove,
  commentControllerSetPin,
  reportControllerCreate,
} from "@/api";
import { ImageViewer } from "@/components/article/ImageViewer";
import {
  createDefaultReportReasons,
  DropdownMenu,
  ReportDialog,
  type MenuItem,
} from "@/components/shared";
import { useManualHtmlTranslate } from "@/hooks/useManualHtmlTranslate";
import { Link } from "@/i18n/routing";
import {
  cn,
  formatCompactNumber,
  formatRelativeTime,
  getErrorMessage,
  prepareCommentHtmlForDisplay,
  showToast,
} from "@/lib";
import { MODAL_IDS, openLoginDialog, openModal } from "@/lib/modal-helpers";
import { useUserStore } from "@/stores";
import { CommentList } from "@/types";
import { type ImageInfo } from "@/types/image";
import {
  Clock,
  Crown,
  EllipsisVertical,
  Languages,
  LoaderCircle,
  MessageCircleHeart,
  MessageCircleMore,
  PencilLine,
  Pin,
  PinOff,
  ShieldAlert,
  ThumbsUp,
  Trash2,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { CertificationBadge } from "../shared/CertificationBadge";
import { ImageWithFallback } from "../shared/ImageWithFallback";
import { Avatar } from "../ui/Avatar";
import { CommentEditor } from "./CommentEditor";
import { CommentImageGallery } from "./CommentImageGallery";
import { CommentReplyList } from "./CommentReplyList";

type CommentItemProps = {
  articleId: string;
  articleAuthorId?: string | number;
  data: CommentList[number] & { images?: (string | ImageInfo)[] };
  onSubmitted?: () => void | Promise<void>;
  onReplyClick?: (commentId: number) => void;
  commentAvatarClassName?: string;
  replyAvatarClassName?: string;
  compact?: boolean;
  activeReplyParentId: string | null;
  setActiveReplyParentId: React.Dispatch<React.SetStateAction<string | null>>;
};

// 使用 memo 优化性能
export const CommentItem = memo(function CommentItem({
  articleId,
  articleAuthorId,
  data,
  onSubmitted,
  onReplyClick,
  commentAvatarClassName = "size-10",
  replyAvatarClassName = "size-5",
  compact = false,
  activeReplyParentId,
  setActiveReplyParentId,
}: CommentItemProps) {
  const tComment = useTranslations("commentList");
  const tCommon = useTranslations("common");
  const tArticleMenu = useTranslations("articleMenu");
  const tAccountInfo = useTranslations("accountInfo");
  const tTime = useTranslations("time");
  const locale = useLocale();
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
  const isAuthenticated = useUserStore((state) => state.isAuthenticated);
  const currentUserId = useUserStore((state) => state.user?.id);
  const [commentState, setCommentState] = useState(data);
  const [viewerVisible, setViewerVisible] = useState(false);
  const [viewerImages, setViewerImages] = useState<string[]>([]);
  const [viewerIndex, setViewerIndex] = useState(0);
  const [viewerZIndexClassName, setViewerZIndexClassName] = useState("z-300!");
  const [isEditing, setIsEditing] = useState(false);
  const [showReportDialog, setShowReportDialog] = useState(false);
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const authorLikedComment = Boolean(commentState.isAuthorLiked);

  // 举报相关
  const reportReasons = createDefaultReportReasons(tArticleMenu);

  const requireAuth = useCallback(() => {
    if (isAuthenticated) return true;
    openLoginDialog();
    return false;
  }, [isAuthenticated]);

  const handleOpenReportDialog = useCallback(() => {
    if (!requireAuth()) return;
    setShowReportDialog(true);
  }, [requireAuth]);

  const handleReportComment = useCallback(
    async (payload: {
      category: "SPAM" | "ABUSE" | "INAPPROPRIATE" | "COPYRIGHT" | "OTHER";
      reason: string;
    }) => {
      if (!commentState.id) return;
      setReportSubmitting(true);
      try {
        await reportControllerCreate({
          body: {
            type: "COMMENT",
            category: payload.category,
            reason: payload.reason,
            reported_comment_id: commentState.id,
            reported_user_id: commentState.author?.id,
          },
        });
      } catch (error) {
        console.error("Failed to report comment:", error);
        showToast(getErrorMessage(error, "举报失败"));
      } finally {
        setReportSubmitting(false);
        setShowReportDialog(false);
      }
    },
    [commentState.id, commentState.author?.id],
  );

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

  // 使用 useMemo 缓存内容处理结果
  const contentHtml = useMemo(
    () => prepareCommentHtmlForDisplay(commentState.content || ""),
    [commentState.content],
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
    html: contentHtml,
    resetKey: `${commentState.id}-${commentState.content}`,
  });

  useEffect(() => {
    setCommentState(data);
  }, [data]);

  const openImageViewer = useCallback(
    (
      images: string[],
      index: number = 0,
      zIndexClassName: string = "z-300!",
    ) => {
      if (!images.length) {
        return;
      }

      setViewerImages(images);
      setViewerIndex(index);
      setViewerZIndexClassName(zIndexClassName);
      setViewerVisible(true);
    },
    [],
  );

  const toggleReplyEditor = useCallback(
    (parentId: string | undefined) => {
      if (!parentId) {
        return;
      }

      if (!isAuthenticated) {
        openLoginDialog();
        return;
      }

      // 如果提供了外部 onReplyClick，优先使用它（用于在 Dialog 中打开回复）
      if (onReplyClick) {
        onReplyClick(Number(parentId));
        return;
      }

      setActiveReplyParentId((current) =>
        current === parentId ? null : parentId,
      );
    },
    [onReplyClick, setActiveReplyParentId, isAuthenticated],
  );

  const handleReplySubmitted = useCallback(async () => {
    setActiveReplyParentId(null);
    await onSubmitted?.();
  }, [setActiveReplyParentId, onSubmitted]);

  const handleDelete = useCallback(async () => {
    if (!commentState.id) return;
    try {
      await commentControllerRemove({
        path: { id: String(commentState.id) },
      });
      await onSubmitted?.();
    } catch (error) {
      console.error("Failed to delete comment:", error);
      showToast(getErrorMessage(error, "删除失败"));
    }
  }, [commentState.id, onSubmitted]);

  const handleTogglePin = useCallback(async () => {
    if (!commentState.id) return;
    try {
      await commentControllerSetPin({
        path: { id: String(commentState.id) },
        body: { is_pinned: !commentState.is_pinned },
      });
      setCommentState((prev) => ({ ...prev, isPinned: !prev.is_pinned }));
      await onSubmitted?.();
    } catch (error) {
      console.error("Failed to toggle pin:", error);
      showToast(getErrorMessage(error, "操作失败"));
    }
  }, [commentState.id, commentState.is_pinned, onSubmitted]);

  // 判断是否有菜单权限
  const isCommentAuthor = currentUserId === commentState.author?.id;
  const isArticleAuthor = String(currentUserId) === articleAuthorId;
  const canDelete = isCommentAuthor;
  const canEdit = isCommentAuthor;
  const canPin = isArticleAuthor && !commentState.parent_id; // 只有文章作者可以置顶主评论

  const menuItems: MenuItem[] = useMemo(() => {
    const items: MenuItem[] = [];
    if (canEdit) {
      items.push({
        label: tCommon("edit"),
        icon: <PencilLine size={16} />,
        onClick: () => setIsEditing(true),
      });
    }
    if (canPin) {
      items.push({
        label: commentState.is_pinned ? tCommon("unpin") : tCommon("pin"),
        icon: commentState.is_pinned ? <PinOff size={16} /> : <Pin size={16} />,
        onClick: handleTogglePin,
      });
    }
    if (canDelete) {
      items.push({
        label: tCommon("delete"),
        icon: <Trash2 size={16} />,
        className: "text-red-500",
        confirmDialog: {
          enabled: true,
          title: tCommon("confirmDelete"),
          description: tCommon("confirmDeleteDescription"),
          confirmText: tCommon("delete"),
          cancelText: tCommon("cancel"),
        },
        onClick: handleDelete,
      });
    }
    // 所有人都能看到举报选项（除了自己举报自己）
    if (!isCommentAuthor) {
      items.push({
        label: tCommon("report"),
        icon: <ShieldAlert size={16} />,
        onClick: handleOpenReportDialog,
        className: "text-red-400",
      });
    }
    return items;
  }, [
    canDelete,
    canEdit,
    canPin,
    commentState.is_pinned,
    handleDelete,
    handleTogglePin,
    handleOpenReportDialog,
    isCommentAuthor,
    tCommon,
  ]);

  const handleToggleLike = useCallback(
    async (commentId: string | undefined) => {
      if (!commentId) return;

      if (!isAuthenticated) {
        openLoginDialog();
        return;
      }

      const targetIsMain = commentState.id === commentId;
      const targetReply = commentState.replies?.find(
        (reply) => reply.id === commentId,
      );
      const previousLiked = targetIsMain
        ? Boolean(commentState.is_liked)
        : Boolean(targetReply?.is_liked);
      const previousLikes = targetIsMain
        ? commentState.likes || 0
        : targetReply?.likes || 0;
      const nextLiked = !previousLiked;
      const nextLikes = Math.max(0, previousLikes + (nextLiked ? 1 : -1));

      setCommentState((current) =>
        current.id === commentId
          ? { ...current, isLiked: nextLiked, likes: nextLikes }
          : {
              ...current,
              replies: current.replies?.map((reply) =>
                reply.id === commentId
                  ? { ...reply, isLiked: nextLiked, likes: nextLikes }
                  : reply,
              ),
            },
      );

      try {
        await commentControllerLike({
          path: { id: String(commentId) },
        });
      } catch (error) {
        setCommentState((current) =>
          current.id === commentId
            ? { ...current, isLiked: previousLiked, likes: previousLikes }
            : {
                ...current,
                replies: current.replies?.map((reply) =>
                  reply.id === commentId
                    ? { ...reply, isLiked: previousLiked, likes: previousLikes }
                    : reply,
                ),
              },
        );
        console.error("Failed to like comment:", error);
        showToast(getErrorMessage(error, "点赞失败"));
      }
    },
    [
      commentState.id,
      commentState.is_liked,
      commentState.likes,
      commentState.replies,
      isAuthenticated,
    ],
  );

  return (
    <article>
      {/* User Info element */}
      <div
        className={cn(
          "px-4 py-1 flex items-center space-x-3",
          !compact && "md:px-6",
        )}
      >
        <Link
          href={`/account/${data.author?.id}`}
          className="flex items-center justify-center"
          onClick={(e) => e.stopPropagation()}
        >
          <Avatar
            className={commentAvatarClassName}
            alt={data.author?.nickname || data.author?.username}
            url={data.author?.avatar}
            frameUrl={data.author?.equipped_decorations?.AVATAR_FRAME?.image_url}
          />
        </Link>

        <div className="grow w-0">
          <Link
            className="flex items-center gap-1"
            href={`/account/${commentState.author?.id}`}
            onClick={(e) => e.stopPropagation()}
          >
            <span
              className={cn(
                "text-sm leading-5 font-semibold ",
                commentState.author?.isMember,
              )}
            >
              {commentState.author?.nickname || commentState.author?.username}
            </span>
            {commentState.author?.certification && (
              <CertificationBadge
                certification={commentState.author.certification}
              />
            )}

            {commentState.author?.equipped_decorations?.ACHIEVEMENT_BADGE && (
              <span
                className="relative size-4 cursor-pointer"
                data-guarded-link-ignore="true"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  e.nativeEvent.stopImmediatePropagation?.();
                  openModal(MODAL_IDS.ACHIEVEMENT_BADGE, {
                    achievementId:
                      commentState.author?.equipped_decorations
                        ?.ACHIEVEMENT_BADGE?.id,
                  });
                }}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" && e.key !== " ") return;
                  e.preventDefault();
                  e.stopPropagation();
                  e.nativeEvent.stopImmediatePropagation?.();
                  openModal(MODAL_IDS.ACHIEVEMENT_BADGE, {
                    achievementId:
                      commentState.author?.equipped_decorations
                        ?.ACHIEVEMENT_BADGE?.id,
                  });
                }}
                role="button"
                tabIndex={0}
              >
                <ImageWithFallback
                  src={
                    commentState.author.equipped_decorations.ACHIEVEMENT_BADGE
                      .image_url ?? ""
                  }
                  alt={
                    commentState.author.equipped_decorations.ACHIEVEMENT_BADGE
                      .name ?? ""
                  }
                  title={
                    commentState.author.equipped_decorations.ACHIEVEMENT_BADGE
                      .name ?? ""
                  }
                  width={16}
                  height={16}
                  className="object-contain"
                />
              </span>
            )}
            {articleAuthorId &&
              String(commentState.author?.id) === String(articleAuthorId) && (
                <span
                  className="truncate leading-3 inline-flex items-center gap-1 px-1 py-0.5 text-xs border border-[#12adb3] rounded-full text-[#12adb3]"
                  title={tComment("originalPoster")}
                >
                  <Crown size={12} className="-rotate-45" />
                  {tComment("originalPoster")}
                </span>
              )}
          </Link>
          <span className="text-xs flex-1 text-muted-foreground">
            {/* {formatRelativeTime(commentState.createdAt, tTime)} */}
            {commentState.floor != null
              ? tComment("floor", { floor: commentState.floor })
              : tComment("unknownFloor")}
          </span>

          {commentState.status === "PENDING" && (
            <span className="inline-flex gap-1 ml-2  rounded-md text-[10px] text-secondary items-center">
              <Clock size={10} />
              {tComment("pendingReview")}
            </span>
          )}
        </div>
        <div className="flex items-center space-x-2">
          {!contentMatchesLocale && (
            <button
              type="button"
              title={tComment("translate")}
              className={cn(
                "flex items-center justify-center outline-none focus:outline-0 border-0",
                "cursor-pointer p-1 hover:bg-muted rounded-lg text-secondary size-7",
                "hover:text-primary",
                isTranslated && "text-primary bg-muted",
                isTranslating && "pointer-events-none opacity-70",
              )}
              onClick={(e) => {
                e.stopPropagation();
                void toggleTranslate();
              }}
            >
              {isTranslating ? (
                <LoaderCircle size={18} className="animate-spin" />
              ) : (
                <Languages size={20} />
              )}
            </button>
          )}
          <DropdownMenu
            items={menuItems}
            trigger={
              <button
                type="button"
                className={cn(
                  "flex items-center justify-center outline-none text-secondary focus:outline-0 border-0",
                  "cursor-pointer p-1 font-semibold size-7 hover:text-primary",
                )}
              >
                <EllipsisVertical size={20} />
              </button>
            }
            position="right"
            menuClassName="top-full"
          />
        </div>
      </div>

      {/* Comment Content element */}
      <div className="py-2">
        <div className={cn("pl-17 pr-4", !compact && "md:pl-19 md:pr-6")}>
          {commentState.author?.equipped_decorations?.COMMENT_BUBBLE ? (
            <div className="relative mt-5 inline-block max-w-full">
              {commentState.author.equipped_decorations.COMMENT_BUBBLE
                .image_url && (
                <div
                  className="absolute -top-5 right-0 w-40 h-10 overflow-hidden cursor-pointer"
                  onClick={(e) => {
                    stopLinkNavigationEvent(e);
                    openModal(MODAL_IDS.COMMENT_BUBBLE, {
                      commentBubbleId:
                        commentState.author?.equipped_decorations?.COMMENT_BUBBLE
                          .id,
                    });
                  }}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" && e.key !== " ") return;
                    stopLinkNavigationEvent(e);
                    openModal(MODAL_IDS.COMMENT_BUBBLE, {
                      commentBubbleId:
                        commentState.author?.equipped_decorations?.COMMENT_BUBBLE
                          .id,
                    });
                  }}
                  role="button"
                  tabIndex={0}
                >
                  <ImageWithFallback
                    src={
                      commentState.author.equipped_decorations.COMMENT_BUBBLE
                        .image_url ?? ""
                    }
                    alt={
                      commentState.author.equipped_decorations.COMMENT_BUBBLE
                        .name ?? ""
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
                    commentState.author?.equipped_decorations?.COMMENT_BUBBLE
                      ?.bubble_color || "",
                }}
              >
                <div
                  key={renderKey}
                  className="whitespace-pre-wrap text-sm wrap-break-word"
                  {...(shouldAutoTranslate
                    ? { "data-auto-translate-comment": true }
                    : {})}
                  dangerouslySetInnerHTML={{ __html: displayHtml }}
                />
              </div>
            </div>
          ) : (
            <div
              key={renderKey}
              className="whitespace-pre-wrap text-sm"
              {...(shouldAutoTranslate
                ? { "data-auto-translate-comment": true }
                : {})}
              dangerouslySetInnerHTML={{ __html: displayHtml }}
            />
          )}
        </div>
        <CommentImageGallery
          images={commentState.images || []}
          imageAltPrefix={`Comment image ${commentState.id}`}
          className={cn("mt-3", !compact && "pr-4 md:pr-6", compact && "pr-4")}
          prevButtonClassName="left-21"
          onOpenImageViewer={openImageViewer}
          compact={compact}
        />
      </div>

      {/* Comment Actions element */}
      <div className={cn("pl-17 pr-4", !compact && "md:pl-19 md:pr-6")}>
        <div className="flex items-center justify-between text-secondary text-sm mt-2">
          <span className="text-xs">
            {formatRelativeTime(commentState.created_at, tTime)}
          </span>
          <div className="flex items-center space-x-4">
            <button
              type="button"
              className={cn(
                "flex items-center space-x-1 focus:outline-0 focus:border-0 border-0 outline-0",
                "cursor-pointer py-1 hover:text-primary",
              )}
              onClick={(e) => {
                e.stopPropagation();
                toggleReplyEditor(commentState.id);
              }}
            >
              <MessageCircleMore size={20} />
              <span className="text-xs">{tComment("reply")}</span>
            </button>
            <button
              type="button"
              className={cn(
                "flex items-center space-x-1 focus:outline-0 focus:border-0 border-0 outline-0",
                "cursor-pointer py-1 hover:text-primary",
                commentState.is_liked && "text-primary",
              )}
              onClick={(e) => {
                e.stopPropagation();
                void handleToggleLike(commentState.id);
              }}
            >
              <ThumbsUp size={20} />
              <span className="text-xs">
                {formatCompactNumber(commentState.likes, {
                  locale,
                  labels: compactNumberLabels,
                })}
              </span>
            </button>
          </div>
        </div>
        {authorLikedComment ? (
          <span className="inline-flex rounded-md bg-[#FF6B6B]/15 px-2 py-1 text-xs text-[#FF6B6B] items-center">
            <MessageCircleHeart size={12} className="mr-1" />
            {tComment("authorLiked")}
          </span>
        ) : null}

        {isEditing ? (
          <CommentEditor
            articleId={articleId}
            commentId={Number(commentState.id ?? 0)}
            initialContent={commentState.content}
            disableImageUpload
            className="px-0! md:px-0! pt-4"
            onSubmitted={() => {
              setIsEditing(false);
              void onSubmitted?.();
            }}
            onCancel={() => setIsEditing(false)}
          />
        ) : null}
        {!isEditing && activeReplyParentId === commentState.id ? (
          <CommentEditor
            articleId={articleId}
            parentId={commentState.id}
            className="px-0! md:px-0! pt-4"
            onSubmitted={handleReplySubmitted}
          />
        ) : null}
      </div>
      {/* Replies element */}
      <CommentReplyList
        articleId={articleId}
        articleAuthorId={articleAuthorId}
        data={commentState}
        activeReplyParentId={activeReplyParentId}
        onToggleReplyEditor={toggleReplyEditor}
        onToggleLike={handleToggleLike}
        onReplySubmitted={handleReplySubmitted}
        onOpenImageViewer={openImageViewer}
        onReplyClick={onReplyClick}
        commentAvatarClassName={commentAvatarClassName}
        replyAvatarClassName={replyAvatarClassName}
        compact={compact}
      />
      {viewerVisible && viewerImages.length > 0 && (
        <ImageViewer
          images={viewerImages}
          initialIndex={viewerIndex}
          visible={viewerVisible}
          onClose={() => setViewerVisible(false)}
          onChange={setViewerIndex}
          enableSidePanel={false}
          zIndexClassName={viewerZIndexClassName}
        />
      )}
      <ReportDialog
        open={showReportDialog}
        onOpenChange={setShowReportDialog}
        reasons={reportReasons}
        loading={reportSubmitting}
        onSubmit={handleReportComment}
      />
    </article>
  );
});
