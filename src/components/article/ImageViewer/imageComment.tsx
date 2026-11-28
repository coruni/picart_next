import { ArticleCommentList } from "@/components/comment/ArticleCommentList.client";
import { CommentEditor } from "@/components/comment/CommentEditor";
import { Avatar } from "@/components/ui/Avatar";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogOverlay,
  DialogTitle,
} from "@/components/ui/Dialog";
import { useRouter } from "@/i18n/routing";
import { ArticleDetail, ArticleList } from "@/types";
import { ChevronRight, FileText, MessageCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { memo, useCallback, useMemo, useState } from "react";

type Article = ArticleList[number] | ArticleDetail;
type ImageCommentProps = {
  article: Article;
  minHeight?: string;
  isExpanded?: boolean;
  authorAvatarClassName?: string;
  commentAvatarClassName?: string;
  replyAvatarClassName?: string;
};

// 使用 memo 优化组件重渲染
export const ImageComment = memo(function ImageComment({
  article,
  minHeight = "auto",
  authorAvatarClassName = "size-9",
  commentAvatarClassName = "size-9",
  replyAvatarClassName = "size-4",
}: ImageCommentProps) {
  const t = useTranslations("commentEditor");
  const tImageViewer = useTranslations("imageViewer");
  const articleId = String(article.id);
  const router = useRouter();
  // 使用 useMemo 缓存作者信息
  const authorInfo = useMemo(
    () => ({
      nickname: article.author?.nickname || article.author?.username || "",
      avatar: article.author?.avatar,
      frameUrl:
        article.author?.equipped_decorations?.AVATAR_FRAME?.image_url || "",
    }),
    [article.author],
  );

  const [refreshKey, setRefreshKey] = useState(0);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [replyParentId, setReplyParentId] = useState<number | undefined>(
    undefined,
  );

  // 使用 useCallback 缓存回调函数
  const handleRefresh = useCallback(() => {
    setRefreshKey((prev) => prev + 1);
  }, []);

  const handleSubmitted = useCallback(async () => {
    await handleRefresh();
    setDialogOpen(false);
    setReplyParentId(undefined);
  }, [handleRefresh]);

  const handleReplyClick = useCallback((commentId: number) => {
    setReplyParentId(commentId);
    setDialogOpen(true);
  }, []);

  const handleDialogOpenChange = useCallback((open: boolean) => {
    setDialogOpen(open);
    if (!open) {
      setReplyParentId(undefined);
    }
  }, []);

  const handleBottomButtonClick = useCallback(() => {
    setReplyParentId(undefined);
    setDialogOpen(true);
  }, []);

  const handleToOriginalPost = () => {
    router.push(`/article/${articleId}`);
  };

  return (
    <>
      <div className="flex flex-col w-full min-h-0">
        <div className=" px-4 py-3 flex items-center space-x-3">
          <div className="flex space-x-3 flex-1">
            <Avatar
              url={authorInfo.avatar}
              frameUrl={authorInfo.frameUrl}
              className={authorAvatarClassName}
            />
            <div className="flex grow">
              <span className="font-semibold text-sm">
                {authorInfo.nickname}
              </span>
            </div>
          </div>
          <div className="flex items-center justify-center">
            {/* 用户操作菜单 */}
          </div>
        </div>

        <div
          className="mx-4 my-2 py-1 px-2 bg-muted flex items-center rounded-md text-secondary justify-between cursor-pointer"
          onClick={handleToOriginalPost}
        >
          <div className="flex items-center flex-1 text-sm gap-2">
            <FileText size={14} />
            <span>{tImageViewer("viewOriginal")}</span>
          </div>
          <ChevronRight size={16} />
        </div>
      </div>

      <div className="flex-1 overflow-hidden min-h-0" style={{ minHeight }}>
        <div className="h-full overflow-y-auto relative">
          <ArticleCommentList
            key={refreshKey}
            articleId={articleId}
            articleAuthorId={article?.author?.id}
            pageSize={10}
            commentCount={article?.comment_count || 0}
            sortClassName="pb-2!"
            showTopCommentEditor={false}
            stickySort={true}
            onReplyClick={handleReplyClick}
            commentAvatarClassName={commentAvatarClassName}
            replyAvatarClassName={replyAvatarClassName}
            compact
          />
        </div>
      </div>

      {/* 底部伪输入框 */}
      <div className="border-t border-border bg-card px-4 py-3 shrink-0">
        <button
          type="button"
          onClick={handleBottomButtonClick}
          className="w-full flex items-center gap-3 px-4 py-2.5 rounded-full bg-muted text-left text-muted-foreground hover:bg-muted/80 transition-colors"
        >
          <MessageCircle className="size-5" />
          <span className="text-sm">{t("placeholder")}</span>
        </button>
      </div>

      {/* 评论弹窗 */}
      <Dialog open={dialogOpen} onOpenChange={handleDialogOpenChange}>
        <DialogOverlay className="z-400!" />

        <DialogContent className="max-w-lg w-[calc(100vw-1rem)] p-0 overflow-visible z-401!">
          <DialogHeader className=" px-4">
            <DialogTitle className=" font-semibol">{t("send")}</DialogTitle>
          </DialogHeader>
          <div className="px-4 pb-4">
            <CommentEditor
              className="px-0! py-0!"
              articleId={articleId}
              parentId={replyParentId}
              onSubmitted={handleSubmitted}
              minHeight={240}
            />
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
});
