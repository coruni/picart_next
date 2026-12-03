import type { Metadata } from "next";
import { ReactNode } from "react";

import backgroundPlaceholder from "@/assets/images/placeholder/background_placeholder.webp";
import { AccountInfo, AccountTabs } from "@/components/account";
import { ImageWithFallback } from "@/components/shared/ImageWithFallback";
import { Sidebar } from "@/components/sidebar/Sidebar";
import { generateAuthorMetadata } from "@/lib/seo";
import { getCurrentUserId } from "@/lib/current-user";
import { getAccountUser } from "../account-user";
import { getImageUrl } from "@/types/image";
interface AccountLayoutProps {
  children: ReactNode;
  params: Promise<{ id: string; locale: string }>;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const user = await getAccountUser(id);
  return generateAuthorMetadata(user);
}

export default async function AccountLayout({
  children,
  params,
}: AccountLayoutProps) {
  const { id } = await params;
  const [user, viewerId] = await Promise.all([
    getAccountUser(id),
    getCurrentUserId(),
  ]);

  return (
    <>
      <div className="fixed z-0 box-border h-56 w-full md:h-75">
        <div className="absolute top-0 left-0 z-2 h-16 w-full bg-linear-to-b from-[#00000066] to-transparent md:h-20" />
        <ImageWithFallback
          quality={95}
          src={getImageUrl(user.background, "large") || backgroundPlaceholder.src}
          fill
          loading="eager"
          alt={`${user.nickname || user.username} background image`}
          className="h-full w-full object-cover object-bottom align-bottom"
        />
        <div className="absolute bottom-0 left-0 z-2 h-18 w-full bg-linear-to-t from-[#00000066] to-transparent md:h-25" />
      </div>

      <div className="relative mt-56 w-full bg-background md:mt-75">
        <AccountInfo user={user} />

        <div className="page-container pt-3! md:px-0 md:pt-4!">
          <div className="left-container">
            <div
              className="top-header-tabs sticky z-5 flex h-14 items-center overflow-x-auto rounded-t-xl border-b border-border bg-card px-4 md:px-6"
              style={{ scrollbarWidth: "none" }}
            >
              <AccountTabs user={user} viewerId={viewerId} />
            </div>
            {children}
          </div>

          <div className="right-container">
            <Sidebar
              showArticleCreate={false}
              showRecommendTag={false}
              showLogin={false}
              showRecommendUser={false}
              author={user}
              tabSticky
              showUserInfo
              showUserAchievements
            />
          </div>
        </div>
      </div>
    </>
  );
}
