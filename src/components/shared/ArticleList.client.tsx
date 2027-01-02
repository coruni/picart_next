"use client";

import { ArticleCard } from "@/components/article";
import { useInfiniteScrollObserver } from "@/hooks/useInfiniteScrollObserver";
import { usePathname } from "@/i18n/routing";
import { ArticleList } from "@/types";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { InfiniteScrollStatus } from "./InfiniteScrollStatus";

type ArticleListClientProps = {
  initArticles: ArticleList;
  initPage: number;
  initTotal: number;
  /**
   * 自定义获取文章的函数
   */
  fetchArticles: (params: any) => Promise<any>;
  /**
   * 传递给 fetchArticles 的额外参数（如 path: { id }）
   */
  fetchParams?: Record<string, any>;
  /**
   * 每页加载数量
   */
  pageSize?: number;

  /**
   * 是否显示关注按钮
   */
  showFollow?: boolean;
  showProfilePinLabel?: boolean;

  /**
   * 缓存 key，用于区分不同列表
   */
  cacheKey?: string;
};

export const ArticleListClient = ({
  initArticles,
  initPage,
  initTotal,
  fetchArticles,
  fetchParams = {},
  pageSize = 20,
  showFollow = true,
  showProfilePinLabel = false,
  cacheKey,
}: ArticleListClientProps) => {
  const t = useTranslations("articleList");
  const pathname = usePathname();

  const filterArticles = useCallback(
    (items: ArticleList) =>
      fetchParams.query?.status === "PUBLISHED"
        ? items.filter((item) => item.status === "PUBLISHED")
        : items,
    [fetchParams.query?.status],
  );

  // 生成唯一的缓存 key
  const storageKey = cacheKey || `article-list-${pathname}`;
  const scrollKey = `${storageKey}-scroll`;

  // 检测是否是刷新操作并清空缓存（在组件初始化时立即执行）
  const getInitialState = () => {
    if (typeof window === "undefined") {
      return { articles: initArticles, page: initPage };
    }

    // 检测页面加载类型
    const navigationType = (
      performance.getEntriesByType(
        "navigation",
      )[0] as PerformanceNavigationTiming
    )?.type;

    if (navigationType === "reload") {
      // 页面刷新，清空缓存
      try {
        sessionStorage.removeItem(storageKey);
        sessionStorage.removeItem(scrollKey);
      } catch (e) {
        console.error("Failed to clear cache on refresh:", e);
      }
      return { articles: initArticles, page: initPage };
    }

    // 尝试从 sessionStorage 恢复状态
    try {
      const cached = sessionStorage.getItem(storageKey);
      if (cached) {
        const { articles, page } = JSON.parse(cached);
        return { articles: filterArticles(articles), page };
      }
    } catch (e) {
      console.error("Failed to restore cache:", e);
    }

    return { articles: initArticles, page: initPage };
  };

  const initialState = getInitialState();
  const isPageRefresh = useRef(
    typeof window !== "undefined" &&
      (
        performance.getEntriesByType(
          "navigation",
        )[0] as PerformanceNavigationTiming
      )?.type === "reload",
  );

  const [page, setPage] = useState(initialState.page);
  const [articles, setArticles] = useState<ArticleList>(initialState.articles);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(
    initialState.articles.length < initTotal,
  );
  const [error, setError] = useState<string | null>(null);
  const [scrollRestored, setScrollRestored] = useState(false);

  // Intersection Observer ref
  const observerRef = useRef<HTMLDivElement>(null);

  // 保存状态到 sessionStorage
  useEffect(() => {
    if (typeof window === "undefined") return;

    const saveState = () => {
      try {
        sessionStorage.setItem(
          storageKey,
          JSON.stringify({
            articles,
            page,
            timestamp: Date.now(),
          }),
        );
      } catch (e) {
        console.error("Failed to cache state:", e);
      }
    };

    saveState();
  }, [articles, page, storageKey]);

  // 页面卸载或隐藏前保存状态（处理 bfcache 和快速返回）
  useEffect(() => {
    if (typeof window === "undefined") return;

    const saveState = () => {
      try {
        sessionStorage.setItem(
          storageKey,
          JSON.stringify({
            articles,
            page,
            timestamp: Date.now(),
          }),
        );
      } catch (e) {
        console.error("Failed to cache state on unload:", e);
      }
    };

    window.addEventListener("beforeunload", saveState);
    window.addEventListener("pagehide", saveState);

    return () => {
      window.removeEventListener("beforeunload", saveState);
      window.removeEventListener("pagehide", saveState);
      // 组件卸载时也保存（SPA 导航离开页面时触发）
      saveState();
    };
  }, [articles, page, storageKey]);

  // 保存滚动位置
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleScroll = () => {
      try {
        sessionStorage.setItem(scrollKey, window.scrollY.toString());
      } catch (e) {
        console.error("Failed to save scroll position:", e);
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });

    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, [scrollKey]);

  // 恢复滚动位置
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      scrollRestored ||
      isPageRefresh.current
    )
      return;

    const restoreScroll = () => {
      try {
        const savedScroll = sessionStorage.getItem(scrollKey);
        if (savedScroll) {
          requestAnimationFrame(() => {
            window.scrollTo(0, parseInt(savedScroll, 10));
            setScrollRestored(true);
          });
        } else {
          setScrollRestored(true);
        }
      } catch (e) {
        console.error("Failed to restore scroll position:", e);
        setScrollRestored(true);
      }
    };

    restoreScroll();

    // 处理 bfcache 恢复（浏览器前进/后退缓存）
    const handlePageShow = () => {
      restoreScroll();
    };
    window.addEventListener("pageshow", handlePageShow);

    return () => {
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, [scrollKey, scrollRestored]);

  // Load more articles function
  const loadMoreArticles = useCallback(async () => {
    if (loading || !hasMore) return;

    setLoading(true);
    setError(null);

    try {
      const response = await fetchArticles({
        ...fetchParams,
        query: {
          ...fetchParams.query,
          page: page,
          limit: pageSize,
        },
      });

      if (response.data?.data?.list) {
        const newArticles = response.data.data.list;

        if (newArticles.length === 0) {
          setHasMore(false);
        } else {
          setArticles((prev) => [...prev, ...filterArticles(newArticles)]);
          setPage(page + 1);

          // Check if we've loaded all articles based on total from response
          const responseTotal = response.data.data.meta?.total || initTotal;
          const totalLoaded = articles.length + newArticles.length;
          if (totalLoaded >= responseTotal) {
            setHasMore(false);
          }
        }
      } else {
        setHasMore(false);
      }
    } catch (err) {
      console.error("Failed to load more articles:", err);
      setError(t("loadFailed"));
    } finally {
      setLoading(false);
    }
  }, [
    loading,
    hasMore,
    page,
    articles.length,
    initTotal,
    fetchArticles,
    filterArticles,
    fetchParams,
    pageSize,
    t,
  ]);

  useInfiniteScrollObserver({
    targetRef: observerRef,
    enabled: hasMore,
    onIntersect: () => {
      if (!loading) {
        loadMoreArticles();
      }
    },
  });

  return (
    <div className="space-y-4">
      {/* Article list */}
      {articles.map((article, index) => (
        <ArticleCard
          article={article}
          key={`${article.id}_${index}`}
          showFollow={showFollow}
          showProfilePinLabel={showProfilePinLabel}
          priority={index < 2}
        />
      ))}

      <InfiniteScrollStatus
        observerRef={observerRef}
        hasMore={hasMore}
        loading={loading}
        error={error}
        isEmpty={articles.length === 0}
        onRetry={loadMoreArticles}
        loadingText={t("loading")}
        idleText={t("loadMore")}
        retryText={t("retry")}
        allLoadedText={t("allLoaded")}
        emptyText={t("noArticles")}
        loadingClassName="text-secondary"
        idleTextClassName="text-secondary"
        endClassName="text-secondary"
        emptyClassName="text-muted-foreground"
      />
    </div>
  );
};
