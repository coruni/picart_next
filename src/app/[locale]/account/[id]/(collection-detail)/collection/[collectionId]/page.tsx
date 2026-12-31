import {
  CollectionAddArticlesButton,
  CollectionArticleListClient,
  CollectionDetailEditButton,
} from "@/components/account";
import { ImageWithFallback } from "@/components/shared/ImageWithFallback";
import { Avatar } from "@/components/ui/Avatar";
import { Link } from "@/i18n/routing";
import { cn, formatCompactNumber } from "@/lib";
import { getCurrentUserId } from "@/lib/current-user";
import { generateCollectionMetadata } from "@/lib/seo";
import { serverApi } from "@/lib/server-api";
import { getImageUrl, hasImage } from "@/types/image";
import { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { cache } from "react";

const getCollectionDetail = cache(async (collectionId: string) => {
  const response = await serverApi.collectionControllerFindOne({
    path: { id: collectionId },
  });

  return response.data?.data ?? null;
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string; collectionId: string; locale: string }>;
}): Promise<Metadata> {
  const { collectionId, locale } = await params;
  const collection = await getCollectionDetail(collectionId);
  return generateCollectionMetadata(collection, locale);
}

export default async function CollectionDetailPage({
  params,
}: {
  params: Promise<{ id: string; collectionId: string; locale: string }>;
}) {
  const { collectionId } = await params;
  const [tCollection, tAccountInfo, locale, currentUserId, collection, itemsResponse] =
    await Promise.all([
      getTranslations("accountCollectionList"),
      getTranslations("accountInfo"),
      getLocale(),
      getCurrentUserId(),
      getCollectionDetail(collectionId),
      serverApi.collectionControllerFindItems({
        path: { id: collectionId },
        query: {
          page: 1,
          limit: 20,
        },
      }),
    ]);

  if (!collection) {
    notFound();
  }

  const owner = collection.user_id
    ? (await serverApi.userControllerFindOne({ path: { id: collection.user_id } })).data?.data
    : undefined;

  const compactNumberLabels = {
    thousand: tAccountInfo("numberUnits.thousand"),
    tenThousand: tAccountInfo("numberUnits.tenThousand"),
    hundredMillion: tAccountInfo("numberUnits.hundredMillion"),
    million: tAccountInfo("numberUnits.million"),
    billion: tAccountInfo("numberUnits.billion"),
  };

  return (
    <>
      <div className="rounded-t-xl bg-card sticky top-header z-10">
        <div className="flex items-center h-14 justify-between gap-3 border-b border-border px-4 py-4 font-semibold">
          <span>{(collection.name || "")}</span>
          {currentUserId === String(collection.user_id) ? (
            <div className="flex items-center gap-3">
              <CollectionAddArticlesButton
                collectionId={collectionId}
                currentUserId={String(collection.user_id)}
              />
              <CollectionDetailEditButton
                collection={{
                  id: collectionId,
                  name: (collection.name || ""),
                  description: collection.description || "",
                  isPublic: collection.is_public,
                  avatar: getImageUrl(collection.avatar, "original"),
                  cover: getImageUrl(collection.cover, "original"),
                }}
              />
            </div>
          ) : null}
        </div>
      </div>
      <section className="overflow-hidden bg-card mb-2">
        {hasImage(collection.cover) && (
          <div className="relative h-42 w-full bg-secondary-background">
            <ImageWithFallback
              fill
              quality={95}
              src={collection.cover}
              alt={(collection.name || "")}
              className="object-cover"
            />

            <div className="absolute inset-0 bg-linear-to-t from-black/45 via-black/10 to-transparent" />
          </div>
        )}

        <div
          className={cn(
            "relative px-4 pb-5 border-b border-border",
            !hasImage(collection.cover) && "pt-5",
          )}
        >
          <div
            className={cn(
              " flex items-start gap-4",
              hasImage(collection.cover) && "-mt-9",
            )}
          >
            <div className="relative size-18 shrink-0 overflow-hidden rounded-2xl border-4 border-card bg-card shadow-sm">
              {hasImage(collection.avatar) || hasImage(collection.cover) ? (
                <ImageWithFallback
                  fill
                  quality={95}
                  src={collection.avatar || collection.cover}
                  alt={(collection.name || "")}
                  className="object-cover"
                />
              ) : (
                <div className="flex size-full items-center justify-center bg-secondary-background text-primary">
                  <span className="text-xl font-semibold">
                    {(collection.name || "").slice(0, 1)}
                  </span>
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1 pt-3">
              <h1 className="truncate text-white/95 font-semibold ">
                {(collection.name || "")}
              </h1>
              <div className="mt-2 text-xs text-secondary">
                {formatCompactNumber(collection.item_count || 0, {
                  locale,
                  labels: compactNumberLabels,
                })}{" "}
                {tCollection("posts")} /{" "}
                {formatCompactNumber(owner?.follower_count || 0, {
                  locale,
                  labels: compactNumberLabels,
                })}{" "}
                {tCollection("followers")}
              </div>
            </div>
          </div>

          {collection.description ? (
            <p className="mt-4 text-xs  text-secondary">
              {collection.description}
            </p>
          ) : null}
          <div className="mt-4 flex justify-end">
            <Link
              href={`/account/${owner?.id}`}
              className="inline-flex items-center justify-self-end gap-3 rounded-xl bg-muted/80 px-3 py-2 transition-colors hover:bg-primary/10"
            >
              <Avatar
                url={owner?.avatar}
                frameUrl={
                  owner?.equipped_decorations?.AVATAR_FRAME?.image_url
                }
                className="size-9 shrink-0"
                alt={owner?.nickname || owner?.username || ""}
              />
              <div className="min-w-0">
                <div className="truncate text-sm font-medium text-foreground">
                  {owner?.nickname || owner?.username}
                </div>
                <div className="truncate text-xs text-muted-foreground">
                  @{owner?.username}
                </div>
              </div>
            </Link>
          </div>
        </div>
      </section>

      <CollectionArticleListClient
        initItems={itemsResponse.data?.data?.list || []}
        initPage={2}
        initTotal={itemsResponse.data?.data?.meta?.total || 0}
        collectionId={collectionId}
      />
    </>
  );
}
