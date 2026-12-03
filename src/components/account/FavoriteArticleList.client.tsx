"use client";

import { ArticleList, ArticleUserList } from "@/types";
import { ArticleListClient as SharedArticleListClient } from "@/components/shared";
import { articleControllerGetFavoritedArticles, ArticleControllerGetFavoritedArticlesResponse } from "@/api";
type FavoriteArticleList = NonNullable<NonNullable<ArticleControllerGetFavoritedArticlesResponse['data']>['list']>
type FavoriteArticleListClientProps = {
    initArticles: ArticleUserList | FavoriteArticleList | ArticleList;
    initPage: number;
    initTotal: number;
    id: string;
    showFollow?: boolean;
};

export const FavoriteArticleList = (props: FavoriteArticleListClientProps) => {
    return (
        <SharedArticleListClient
            initArticles={props.initArticles as ArticleList}
            showFollow={props.showFollow}
            initPage={props.initPage}
            initTotal={props.initTotal}
            fetchArticles={articleControllerGetFavoritedArticles}
            fetchParams={{ path: { id: props.id } }}
            cacheKey={`account-favorites-${props.id}`}
        />
    );
};
