import type {
  ConfigControllerGetAdvertisementConfigResponse,
  ConfigControllerGetPublicConfigsResponse,
  DtoAchievementDto,
  DtoCategoryDto,
  DtoCommentDto,
  DtoDecorationActivityDto,
  DtoOrderDto,
  DtoPermissionDto,
  DtoPointsActivityDto,
} from "@/api/types.gen";
import type {
  ArticleList,
  BannerList,
  ConfigList,
  DecorationList,
  RolePaginated,
  TagList,
  UserList,
  UserProfile,
} from "@/types";

export type DashboardUserItem = UserList[number];
export type DashboardArticleItem = ArticleList[number];
export type DashboardTagItem = TagList[number];
export type DashboardCategoryItem = DtoCategoryDto;
export type DashboardRoleItem = RolePaginated[number];
export type DashboardPermissionItem = DtoPermissionDto;
export type DashboardBannerItem = BannerList[number];
export type DashboardCommentItem = DtoCommentDto;
export type DashboardOrderItem = DtoOrderDto;
export type DashboardConfigItem = ConfigList[number];
export type DashboardDecorationItem = DecorationList[number];
export type DashboardReportItem = Record<string, unknown>;
export type DashboardAchievementItem = DtoAchievementDto;
export type DashboardPointsActivityItem = DtoPointsActivityDto;
export type DashboardDecorationActivityItem = DtoDecorationActivityDto;
export type DashboardPublicConfig = NonNullable<
  ConfigControllerGetPublicConfigsResponse["data"]
>;
export type DashboardAdvertisementConfig = NonNullable<
  ConfigControllerGetAdvertisementConfigResponse["data"]
>;

export type DashboardSummary = {
  usersTotal: number;
  articlesTotal: number;
  commentsTotal: number;
  ordersTotal: number;
  pendingOrdersTotal: number;
  configsTotal: number;
};

export type DashboardOverviewData = {
  user: UserProfile;
  summary: DashboardSummary;
  users: DashboardUserItem[];
  articles: DashboardArticleItem[];
  comments: DashboardCommentItem[];
  orders: DashboardOrderItem[];
  configs: DashboardConfigItem[];
  publicConfig: DashboardPublicConfig | null;
  advertisementConfig: DashboardAdvertisementConfig | null;
  pendingOrderNos: string[];
};

export type DashboardHotSearchItem = {
  id?: string;
  keyword: string;
  count: number;
  createdAt?: string;
  updatedAt?: string;
};
