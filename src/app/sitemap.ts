import {
  articleControllerGetPublishedArticleIds,
  categoryControllerFindAll,
  searchControllerSearchUsers,
  tagControllerFindAll,
} from "@/api";
import { routing } from "@/i18n/routing";
import { getLocalizedPath, getPublicConfig } from "@/lib/seo";
import type { MetadataRoute } from "next";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
const PAGE_SIZE = 100;
const MAX_PAGES = 10;
export const revalidate = 3600;

type SitemapItem = {
  id: string;
  created_at?: string;
  updated_at?: string;
  children?: SitemapItem[];
};

type PagedApiResponse<T> = {
  data?: {
    data?: {
      list?: T[];
    };
  };
};

function toAbsoluteUrl(locale: string, path: string) {
  return new URL(getLocalizedPath(locale, path), APP_URL).toString();
}

async function collectPagedItems<T>(
  fetchPage: (page: number, limit: number) => Promise<unknown>,
): Promise<T[]> {
  const items: T[] = [];

  for (let page = 1; page <= MAX_PAGES; page += 1) {
    let response: PagedApiResponse<T>;

    try {
      response = (await fetchPage(page, PAGE_SIZE)) as PagedApiResponse<T>;
    } catch (error) {
      // 单个数据源失败不应导致整张 sitemap 构建失败。
      // 已取到的分页保留，后续分页放弃。
      console.error("[sitemap] 列表数据获取失败，跳过剩余分页:", error);
      break;
    }

    const pageItems = response.data?.data?.list ?? [];

    if (!Array.isArray(pageItems) || pageItems.length === 0) {
      break;
    }

    items.push(...pageItems);

    if (pageItems.length < PAGE_SIZE) {
      break;
    }
  }

  return items;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const config = await getPublicConfig();
  if (config?.maintenance_mode) {
    return [];
  }

  const [categories, tags, publishedArticles, users] = await Promise.all([
    collectPagedItems<SitemapItem>((page, limit) =>
      categoryControllerFindAll({ query: { page, limit } }),
    ),
    collectPagedItems<SitemapItem>((page, limit) =>
      tagControllerFindAll({ query: { page, limit } }),
    ),
    articleControllerGetPublishedArticleIds({
      next: { revalidate: 3600 },
    })
      .then((response) => response.data?.data ?? [])
      .catch((error) => {
        console.error("[sitemap] 已发布文章 ID 获取失败:", error);
        return [];
      }),
    collectPagedItems<SitemapItem>((page, limit) =>
      searchControllerSearchUsers({ query: { page, limit } }),
    ),
  ]);

  const urls: MetadataRoute.Sitemap = [];
  const addPath = (
    path: string,
    options?: Pick<MetadataRoute.Sitemap[number], "changeFrequency" | "priority" | "lastModified">,
  ) => {
    routing.locales.forEach((locale) => {
      urls.push({
        url: toAbsoluteUrl(locale, path),
        ...options,
      });
    });
  };

  addPath("/", { changeFrequency: "daily", priority: 1 });
  addPath("/topic", { changeFrequency: "weekly", priority: 0.8 });

  categories.forEach((category: SitemapItem) => {
    const children = category.children || [];
    if (children.length > 0) {
      children.forEach((child) => {
        addPath(`/channel/${category.id}/${child.id}`, {
          changeFrequency: "weekly",
          priority: 0.7,
        });
      });
      return;
    }

    addPath(`/channel/${category.id}`, {
      changeFrequency: "weekly",
      priority: 0.7,
    });
  });

  tags.forEach((tag: SitemapItem) => {
    addPath(`/topic/${tag.id}`, {
      changeFrequency: "weekly",
      priority: 0.7,
    });
  });

  publishedArticles.forEach((articleId) => {
    addPath(`/article/${articleId}`, {
      changeFrequency: "weekly",
      priority: 0.9,
    });
  });

  users.forEach((user: SitemapItem) => {
    addPath(`/account/${user.id}`, {
      changeFrequency: "monthly",
      priority: 0.5,
      lastModified: user.updated_at || user.created_at,
    });
  });

  return urls;
}
