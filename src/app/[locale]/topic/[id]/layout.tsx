import { ImageWithFallback } from "@/components/shared/ImageWithFallback";
import { Sidebar } from "@/components/sidebar/Sidebar";
import { TopicInfo, TopicTabs } from "@/components/topic";
import { generateTagMetadata } from "@/lib/seo";
import { serverApi } from "@/lib/server-api";
import { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReactNode } from "react";
import { cache } from "react";
interface TopicDetailLayoutProps {
    children: ReactNode;
    params: Promise<{ id: string; locale: string }>;
}

const getTopicTag = cache(async (id: string) => {
    const { data } = await serverApi.tagControllerFindOne({ path: { id } });
    return data?.data ?? null;
});
// 动态生成元数据
export async function generateMetadata({
    params,
}: {
    params: Promise<{ locale: string, id: string }>;
}): Promise<Metadata> {
    const { id, locale } = await params;
    const tag = await getTopicTag(id);

    if (!tag) {
        return {
            title: "Tag Not Found",
        };
    }

    return generateTagMetadata(tag, locale);
}

export default async function TopicDetailLayout({ children, params }: TopicDetailLayoutProps) {
    const { id } = await params;
    const tag = await getTopicTag(id);
    if (!tag) {
        notFound();
    }

    return (
        <>
            {/* 背景 */}
            <div className="fixed h-75 w-full z-0">
                <div className="absolute top-0 left-0 w-full z-2 bg-linear-to-b from-[#00000066] to-transparent h-20" />
                <ImageWithFallback quality={95} src={tag.background || tag.avatar || '/placeholder/topic_placeholder.png'} fill alt={`${tag.name} background image`} className="w-full h-full object-cover" />
                <div className="absolute bottom-0 left-0 w-full z-2 bg-linear-to-t from-[#00000066] to-transparent h-25" />
            </div>

            {/* 页面内容 */}
            <div className="mt-75 w-full relative bg-border ">
                {/* 标签信息 */}
                <TopicInfo tag={tag} isFollowed={tag.is_followed} />
                {/* 子页面内容 */}
                <div className="page-container pt-4!">
                    <div className="left-container">
                        {/* Tabs 导航 */}
                        <div className="top-header-tabs px-8 h-14 flex items-center border-b border-border sticky bg-card z-5 rounded-t-xl">
                            <TopicTabs />
                        </div>
                        {children}
                    </div>
                    <div className="right-container">
                        {/* 侧边栏内容 */}
                        <Sidebar showArticleCreate={true} showRecommendTag={false} showRecommendUser={false} />
                    </div>
                </div>
            </div>
        </>
    );
}
