import recommendUserLeft from "@/assets/images/sidebar/recommend/recommend_user_left.png";
import recommendUserRight from "@/assets/images/sidebar/recommend/recommend_user_right.png";
import sloganThumb from "@/assets/images/sidebar/recommend/slogan_thumb.webp";
import { Link } from "@/i18n/routing";
import { cn } from "@/lib";
import { serverApi } from "@/lib/server-api";
import { UserList } from "@/types";
import { Plus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Image from "next/image";
import { GuardedLink } from "../shared";
import { AchievementBadge } from "../shared/AchievementBadge";
import { CertificationBadge } from "../shared/CertificationBadge";
import { ImageWithFallback } from "../shared/ImageWithFallback";
import { Avatar } from "../ui/Avatar";
import { FollowButtonWithStatus } from "../ui/FollowButtonWithStatus";

// 根据用户数据生成标语
const getUserSlogan = (
  user: UserList[number],
  t: (key: string) => string,
): string => {
  const articleCount = user.article_count || 0;
  const followerCount = (user as any).followerCount || 0;

  // 高文章数 + 高粉丝数
  if (articleCount >= 50 && followerCount >= 1000) {
    return t("slogan.popularCreator");
  }
  // 高文章数
  if (articleCount >= 50) {
    return t("slogan.prolificCreator");
  }
  // 高粉丝数
  if (followerCount >= 1000) {
    return t("slogan.influentialCreator");
  }
  // 中等活跃度
  if (articleCount >= 10 || followerCount >= 100) {
    return t("slogan.activeCreator");
  }
  // 新手但有潜力
  if (articleCount > 0 && articleCount < 10) {
    return t("slogan.risingStar");
  }
  // 默认
  return t("slogan.newCreator");
};

export const RecommendUserWidget = async () => {
  const t = await getTranslations("sidebar");

  let users: UserList = [];
  try {
    const { data } = await serverApi.userControllerFindAll({
      query: {
        page: 1,
        limit: 3,
      },
    });
    users = data?.data?.list || [];
  } catch (error) {
    console.error("Failed to fetch users:", error);
    return (
      <section className="py-4 px-2 bg-card rounded-xl">
        <div className=" text-ellipsis line-clamp-1 overflow-hidden leading-6 font-medium mb-3 px-2">
          <span>{t("recommendUsers")}</span>
        </div>
        <div className="text-center py-4 text-muted-foreground text-sm">
          {t("loadError")}
        </div>
      </section>
    );
  }

  const userCard = (user: UserList[number]) => {
    const isFollowed = Boolean(user.is_followed);

    return (
      <GuardedLink
        href={`/account/${user.id}`}
        className="px-2 cursor-pointer block hover:bg-primary/15 rounded-xl pb-5"
        key={user.id}
      >
        <div className="py-2 my-1 flex items-center">
          <Avatar url={user.avatar} className=" size-8" />
          <div className="ml-3 flex-1 space-x-1 flex items-center">
            <span
              className={cn(
                "font-bold text-base leading-5 text-foreground/90 hover:text-primary",
                user?.is_member ,
              )}
            >
              {user?.nickname || user?.username}
            </span>
            {user?.certification && (
              <CertificationBadge certification={user.certification} />
            )}
            {user?.equipped_decorations?.ACHIEVEMENT_BADGE && (
              <AchievementBadge
                achievement={user.equipped_decorations?.ACHIEVEMENT_BADGE}
              />
            )}
          </div>
          {!isFollowed && (
            <FollowButtonWithStatus className="min-w-13 max-w-16" author={user}>
              <Plus size={16} strokeWidth={3} />
            </FollowButtonWithStatus>
          )}
        </div>
        <div className="grid grid-cols-3 gap-2 pb-2">
          {user.articles?.map((article) => (
            <div
              className="size-24 relative rounded-lg overflow-hidden"
              key={article.id}
            >
              <ImageWithFallback
                src={article.cover || (article.images?.[0] ?? "")}
                fill
                sizes="96px"
                className="object-cover rounded-lg"
                alt={`articleId_${String(article.id)}`}
              />
            </div>
          ))}
        </div>
        <div
          className="px-4 flex items-center justify-center h-12 w-full bg-no-repeat"
          style={{
            backgroundImage: `url(${recommendUserLeft.src}),url(${recommendUserRight.src})`,
            backgroundSize: "24px 20px, 24px 20px",
            backgroundPosition: "left top, right bottom",
          }}
        >
          <span className="text-sm line-clamp-1 wrap-break-word text-muted-foreground flex-1 text-center">
            <div className="flex items-center justify-center space-x-1">
              <Image
                src={sloganThumb}
                alt="slogan thumb"
                className=" object-contain size-5"
              />
              <span>{getUserSlogan(user, t)}</span>
            </div>
          </span>
        </div>
      </GuardedLink>
    );
  };

  return (
    <section className="py-4 px-2 bg-card rounded-xl">
      <div className=" text-ellipsis line-clamp-1 overflow-hidden leading-6 font-semibold mb-3 px-2">
        <span>{t("recommendUsers")}</span>
      </div>
      {users.map((user) => userCard(user))}
      <div className="px-2 mt-2">
        <Link
          href="/recommend/user"
          className="text-sm text-primary hover:text-primary/80 cursor-pointer"
        >
          {t("viewMore")}
        </Link>
      </div>
    </section>
  );
};
