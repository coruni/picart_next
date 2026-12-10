"use client";

import { userControllerFollow, userControllerUnfollow } from "@/api";
import { cn } from "@/lib";
import { MODAL_IDS } from "@/lib/modal-helpers";
import { useModalStore } from "@/stores";
import { useUserStore } from "@/stores/useUserStore";
import { ArticleDetail, ArticleList, RecommendUserList, UserList } from "@/types";
import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Button } from "./Button";

type Author =
  | ArticleList[number]["author"]
  | ArticleDetail["author"]
  | UserList[number]
  | RecommendUserList[number];

type FollowButtonWithStatusProps = {
  author: Author;
  size?: "sm" | "md" | "lg";
  className?: string;
  children?: React.ReactNode;
  onFollowChange?: (isFollowed: boolean) => void;
  forceShow?: boolean;
};

export const FollowButtonWithStatus = ({
  author,
  size = "md",
  className,
  children,
  onFollowChange,
  forceShow = false,
}: FollowButtonWithStatusProps) => {
  const t = useTranslations("followButton");
  const user = useUserStore((state) => state.user);
  const initialIsFollowed = Boolean(author?.is_followed);
  const [isFollowed, setIsFollowed] = useState(initialIsFollowed);
  const [isLoading, setIsLoading] = useState(false);
  const [isAnimating, setIsAnimating] = useState(false);
  const [isHiding, setIsHiding] = useState(false);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isAuthenticated = useUserStore((state) => state.isAuthenticated);
  const openModal = useModalStore((state) => state.openModal);
  useEffect(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }

    setIsFollowed(initialIsFollowed);
    setIsAnimating(false);
    setIsHiding(false);
  }, [initialIsFollowed, author?.id]);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
      }
      if (resetTimerRef.current) {
        clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  if (!author || user?.id === author.id) {
    return null;
  }

  if (isFollowed && !isAnimating && !isHiding && !forceShow) {
    return null;
  }

  const handleFollowToggle = async (
    event: React.MouseEvent<HTMLButtonElement>,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    event.nativeEvent.stopImmediatePropagation();
    if (!isAuthenticated) {
      // 打开登录弹窗
      openModal(MODAL_IDS.LOGIN);
      return;
    }

    if (isLoading || isAnimating) {
      return;
    }

    setIsLoading(true);

    try {
      if (isFollowed) {
        await userControllerUnfollow({
          path: { id: author.id!.toString() },
        });
        setIsFollowed(false);
        onFollowChange?.(false);
      } else {
        await userControllerFollow({
          path: { id: author.id!.toString() },
        });
        setIsFollowed(true);
        setIsAnimating(true);
        onFollowChange?.(true);

        if (hideTimerRef.current) {
          clearTimeout(hideTimerRef.current);
        }
        if (resetTimerRef.current) {
          clearTimeout(resetTimerRef.current);
        }

        hideTimerRef.current = setTimeout(() => {
          setIsHiding(true);
        }, 600);

        resetTimerRef.current = setTimeout(() => {
          setIsAnimating(false);
          setIsHiding(false);
        }, 1000);
      }
    } catch {
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Button
      variant={isFollowed ? "outline" : "default"}
      className={cn(
        "ml-2 rounded-full overflow-hidden transition-all duration-500 ease-in-out",
        isAnimating && !isHiding && "w-10! px-3!",
        isHiding && "translate-x-8 scale-0 opacity-0",
        !isAnimating && !isHiding && "px-6",
        isFollowed && "bg-muted text-muted-foreground border-muted hover:bg-muted/80 hover:text-muted-foreground",
        className,
      )}
      onClick={handleFollowToggle}
      disabled={isLoading || isAnimating}
      loading={isLoading}
      size={size}
    >
      {children ? (
        children
      ) : (
        <div className="relative flex h-full w-full items-center justify-center">
          <span
            className={cn(
              "whitespace-nowrap text-xs transition-all duration-300",
              isAnimating && "scale-0 opacity-0",
            )}
          >
            {isLoading && !isAnimating
              ? "..."
              : isFollowed
                ? t("following")
                : t("follow")}
          </span>
          {isAnimating ? (
            <Check
              className={cn(
                "absolute size-4 transition-all duration-300",
                "animate-in fade-in-50 zoom-in-50",
              )}
            />
          ) : null}
        </div>
      )}
    </Button>
  );
};
