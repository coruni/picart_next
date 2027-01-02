import { ArticleListClient } from "@/components/home/ArticleList.client";
import { serverApi } from "@/lib/server-api";

export default async function HomePage() {
  const query = {
    page: 1,
    limit: 20,
    sort: "popular" as const,
    status: "PUBLISHED",
  };

  const initialData = await serverApi.articleControllerFindAll({
    query,
    cache: "no-store",
    next: { revalidate: 0 },
  });

  const articles = (initialData?.data?.data?.list || []).filter(
    (article) => article.status === "PUBLISHED",
  );
  const total = initialData?.data?.data?.meta?.total || 0;

  return (
    <ArticleListClient
      showFollow={false}
      initArticles={articles}
      initTotal={total}
      initPage={2}
    />
  );
}
