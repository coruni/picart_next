/**
 * 通用类型定义
 * - 基于 `@/api/types.gen` 的响应类型提取业务常用数据结构。
 */

// 供外部直接取用的原始响应类型
export type {
  ArticleControllerFindAllResponse,
  DecorationControllerFindAllResponse,
} from "@/api/types.gen";

import type {
  ArticleControllerFindAllResponse,
  ArticleControllerFindByAuthorResponse,
  ArticleControllerFindOneResponse,
  ArticleControllerFindRecommendationsResponse,
  ArticleControllerGetBrowseHistoryResponse,
  ArticleControllerSearchResponse,
  BannerControllerFindActiveResponse,
  BannerControllerFindAllResponse,
  BannerControllerFindOneResponse,
  CategoryControllerFindAllResponse,
  CategoryControllerFindOneResponse,
  CommentControllerFindAllResponse,
  CommentControllerFindOneResponse,
  CommentControllerGetUserCommentsResponse,
  CollectionControllerFindOneResponse,
  ConfigControllerFindAllResponse,
  ConfigControllerFindByGroupResponse,
  ConfigControllerGetAdvertisementConfigResponse,
  DecorationControllerFindAllResponse,
  DecorationControllerFindOneResponse,
  DecorationControllerGetCurrentDecorationsResponse,
  DecorationControllerGetMyDecorationsResponse,
  MessageControllerFindAllResponse,
  MessageControllerFindOneResponse,
  MessageControllerGetUnreadCountResponse,
  PermissionControllerFindAllResponse,
  ReportControllerFindAllResponses,
  ReportControllerFindOneResponses,
  ReportControllerGetStatisticsResponses,
  RoleControllerFindAllResponse,
  RoleControllerFindOneResponse,
  RoleControllerFindWithPaginationResponse,
  TagControllerFindAllResponse,
  TagControllerFindOneResponse,
  UploadControllerFindAllResponse,
  UploadControllerUploadFileResponse,
  UserControllerFindAllResponse,
  UserControllerFindOneResponse,
  UserControllerGetProfileResponse,
  UserControllerGetUserConfigResponse,
  UserControllerGetWalletBalanceResponse,
  UserControllerGetWalletTransactionsResponse,
  UserControllerLoginResponse,
  UserControllerRecommendRandomResponse,
  UserControllerRegisterUserResponse,
} from "@/api/types.gen";

type FirstResponse<T> = T[keyof T];
type ResponseList<T extends { data?: unknown }> = NonNullable<T["data"]> extends { list?: infer L }
  ? NonNullable<L> : NonNullable<T["data"]>;

// ==================== 基于响应提取的数据类型 ====================

// 用户
type ProfileResponseData = NonNullable<UserControllerGetProfileResponse["data"]>;

// 登录/注册接口不返回认证信息，会话里的 user 可能没有 certification
export type UserProfile = Omit<ProfileResponseData, "certification"> & {
  certification?: ProfileResponseData["certification"];
};
export type UserList = ResponseList<UserControllerFindAllResponse>;
/** 随机推荐用户（/user/recommend/random）：返回 { list, total, limit }，不含 email/phone/wallet */
export type RecommendUserList = ResponseList<UserControllerRecommendRandomResponse>;
export type UserDetail = NonNullable<UserControllerFindOneResponse["data"]>;
export type LoginResult = NonNullable<UserControllerLoginResponse["data"]>;
export type RegisterResult = NonNullable<UserControllerRegisterUserResponse["data"]>;
export type WalletBalance = NonNullable<UserControllerGetWalletBalanceResponse["data"]>;
export type WalletTransactions = ResponseList<UserControllerGetWalletTransactionsResponse>;
export type UserConfigData = NonNullable<UserControllerGetUserConfigResponse["data"]>;

// 文章
export type ArticleList = ResponseList<ArticleControllerFindAllResponse>;
export type ArticleUserList = ResponseList<ArticleControllerFindByAuthorResponse>;
export type ArticleDetail = NonNullable<ArticleControllerFindOneResponse["data"]>;
export type ArticleSearchResult = ResponseList<ArticleControllerSearchResponse>;
export type ArticleRecommendations = ResponseList<ArticleControllerFindRecommendationsResponse>;
export type BrowseHistory = NonNullable<ArticleControllerGetBrowseHistoryResponse["data"]>;

// 角色与权限
export type RoleList = ResponseList<RoleControllerFindAllResponse>;
export type RoleDetail = NonNullable<RoleControllerFindOneResponse["data"]>;
export type RolePaginated = ResponseList<RoleControllerFindWithPaginationResponse>;
export type PermissionList = PermissionControllerFindAllResponse;

// 分类与标签
export type CategoryList = ResponseList<CategoryControllerFindAllResponse>;
export type CategoryDetail = NonNullable<CategoryControllerFindOneResponse["data"]>;
export type TagList = ResponseList<TagControllerFindAllResponse>;
export type TagDetail = NonNullable<TagControllerFindOneResponse["data"]>;

// 装饰
export type DecorationList = ResponseList<DecorationControllerFindAllResponse>;
export type DecorationDetail = NonNullable<DecorationControllerFindOneResponse["data"]>;
export type MyDecorations = ResponseList<DecorationControllerGetMyDecorationsResponse>;
export type CurrentDecorations = NonNullable<DecorationControllerGetCurrentDecorationsResponse["data"]>;

// 消息
export type MessageList = ResponseList<MessageControllerFindAllResponse>;
export type MessageDetail = NonNullable<MessageControllerFindOneResponse["data"]>;
export type UnreadCount = NonNullable<MessageControllerGetUnreadCountResponse["data"]>;

// 配置
export type ConfigList = ResponseList<ConfigControllerFindAllResponse>;
export type ConfigByGroup = ResponseList<ConfigControllerFindByGroupResponse>;
// 公开配置是动态键值表；在消费前验证配置值，不沿用生成器的对象占位类型。
export type PublicConfigs = Record<string, unknown>;
export type AdvertisementConfig = NonNullable<ConfigControllerGetAdvertisementConfigResponse["data"]>;

// 上传
export type UploadList = UploadControllerFindAllResponse;
export type UploadResultData = UploadControllerUploadFileResponse;

// Banner
export type BannerList = ResponseList<BannerControllerFindAllResponse>;
export type BannerDetail = NonNullable<BannerControllerFindOneResponse["data"]>;
export type ActiveBanners = NonNullable<BannerControllerFindActiveResponse["data"]>;

// 举报
export type ReportList = FirstResponse<ReportControllerFindAllResponses>;
export type ReportDetail = FirstResponse<ReportControllerFindOneResponses>;
export type ReportStatistics = FirstResponse<ReportControllerGetStatisticsResponses>;

// 评论
export type AllComments = ResponseList<CommentControllerFindAllResponse>;
export type CommentList = NonNullable<CommentControllerFindOneResponse["data"]>[];
export type UserCommentList = ResponseList<CommentControllerGetUserCommentsResponse>;
export type CollectionDetail = NonNullable<CollectionControllerFindOneResponse["data"]>;

// ==================== 通用结构类型 ====================

import "./translate";

// 分页参数
export interface PaginationParams {
  page: number;
  pageSize: number;
}

// 通用分页响应
export interface PaginationResponse<T> {
  list: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

// 本地用户信息（扩展）
export interface User {
  id: string;
  username: string;
  nickname?: string;
  email?: string;
  phone?: string;
  avatar?: string;
  wallet?: number;
  points?: number;
  createdAt: string;
  updatedAt: string;
}

// 表单字段错误
export interface FieldError {
  field: string;
  message: string;
}

// 通用选项
export interface Option<T = string> {
  label: string;
  value: T;
  disabled?: boolean;
}

// 菜单项
export interface MenuItem {
  id: string;
  label: string;
  icon?: string;
  path?: string;
  children?: MenuItem[];
}

// 上传文件状态
export interface UploadFile {
  uid: string;
  name: string;
  status: "uploading" | "done" | "error";
  url?: string;
  percent?: number;
}

// 表格列定义
export interface TableColumn<T = any> {
  key: string;
  title: string;
  dataIndex?: keyof T;
  width?: number;
  align?: "left" | "center" | "right";
  render?: (value: any, record: T, index: number) => React.ReactNode;
  sorter?: boolean;
  fixed?: "left" | "right";
}

// 排序参数
export interface SortParams {
  field: string;
  order: "asc" | "desc";
}

// 过滤参数
export interface FilterParams {
  [key: string]: any;
}
