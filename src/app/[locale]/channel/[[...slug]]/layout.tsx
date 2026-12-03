import emptyPng from "@/assets/images/placeholder/empty.png";
import { ChannelNav } from "@/components/channel/ChannelNav";
import { ChannelSort } from "@/components/channel/ChannelSort.client";
import { ChannelTabs } from "@/components/channel/ChannelTabs";
import { ImageWithFallback } from "@/components/shared/ImageWithFallback";
import { Sidebar } from "@/components/sidebar/Sidebar";
import { APP_NAME } from "@/constants";
import {
  buildLocalizedAlternates,
  generateSiteMetadata,
  getLocalizedPath,
  getPublicCategories,
  getPublicConfig,
} from "@/lib/seo";
import { ReactNode } from "react";

interface ChannelLayoutProps {
  children: ReactNode;
  params: Promise<{ slug?: string[]; locale: string }>;
}

export async function generateMetadata({ params }: ChannelLayoutProps) {
  const { slug, locale } = await params;

  if (!slug || slug.length === 0) {
    return generateSiteMetadata(locale);
  }

  const pid = slug[0];

  const categories = await getPublicCategories();
  const currentChannel = categories.find(
    (item) => item.id === pid,
  );

  if (!currentChannel) {
    return generateSiteMetadata(locale);
  }

  const config = await getPublicConfig();
  const siteName = config?.site_name || APP_NAME;

  const title = currentChannel.name;
  const description =
    currentChannel.description ||
    `${currentChannel.article_count || 0} posts · ${currentChannel.follow_count || 0} followers`;
  const path = slug.length > 0 ? `/channel/${slug.join("/")}` : "/channel";

  return {
    title,
    description,
    alternates: buildLocalizedAlternates(locale, path),
    openGraph: {
      type: "website",
      locale,
      siteName,
      url: getLocalizedPath(locale, path),
      title,
      description,
      images:
        currentChannel.cover?.origin || currentChannel.avatar?.origin
          ? [
              {
                url: currentChannel.cover?.origin || currentChannel.avatar?.origin,
                width: 1200,
                height: 630,
                alt: currentChannel.name,
              },
            ]
          : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images:
        currentChannel.cover?.origin || currentChannel.avatar?.origin
          ? [currentChannel.cover?.origin || currentChannel.avatar?.origin]
          : undefined,
    },
  };
}

export default async function ChannelLayout({
  children,
  params,
}: ChannelLayoutProps) {
  const { slug } = await params;

  if (!slug || slug.length === 0) {
    return <>{children}</>;
  }

  const pid = slug[0];

  const categories = await getPublicCategories();
  const currentChannel = categories.find(
    (item) => item.id === pid,
  );

  if (!currentChannel) {
    return <>{children}</>;
  }

  return (
    <>
      <div className="top-header fixed h-101 w-full">
        <ImageWithFallback
          quality={95}
          src={
            currentChannel?.background?.origin ||
            currentChannel?.avatar?.origin ||
            emptyPng
          }
          fill
          alt={`${currentChannel?.name} background image`}
          className="w-full h-full object-cover"
          />
        <div
          className="absolute bottom-0 left-0 w-full z-2 h-70"
          style={{
            background:
              "linear-gradient(180deg, color-mix(in srgb, var(--background) 0%, transparent) 0%, var(--background) 100%)",
          }}
        />
      </div>

      <ChannelNav channels={categories} currentId={Number(pid)} />

      <div className="relative mt-60 w-full">
        <div className="page-container">
          <div className="left-container">
            <div className="top-header px-6 h-14 flex items-center gap-4 border-b border-border sticky bg-card z-5 rounded-t-xl">
              <ChannelTabs parentId={pid}>{currentChannel.children}</ChannelTabs>
              <ChannelSort />
            </div>
            {children}
          </div>
          <div className="right-container">
            <Sidebar />
          </div>
        </div>
      </div>
    </>
  );
}
