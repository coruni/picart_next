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
  CommentControllerGetUserCommentsResponse,
  CollectionControllerFindOneResponse,
  ConfigControllerFindAllResponse,
  ConfigControllerFindByGroupResponse,
  ConfigControllerGetAdvertisementConfigResponse,
  ConfigControllerGetPublicConfigsResponse,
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
  UserControllerRegisterUserResponse,
} from "@/api/types.gen";

type FirstResponse<T> = T[keyof T];

// 响应体的 data / list 在新 spec 里都是可选字段，索引前先收窄
type PageList<T> = NonNullable<T> extends { list?: infer L }
  ? NonNullable<L>
  : never;

// ==================== 基于响应提取的数据类型 ====================

// 用户
type ProfileResponseData = NonNullable<UserControllerGetProfileResponse["data"]>;

// 登录/注册接口不返回认证信息，会话里的 user 可能没有 certification
export type UserProfile = Omit<ProfileResponseData, "certification"> & {
  certification?: ProfileResponseData["certification"];
};
export type UserList = PageList<UserControllerFindAllResponse["data"]>;
export type UserDetail = NonNullable<UserControllerFindOneResponse["data"]>;
export type LoginResult = NonNullable<UserControllerLoginResponse["data"]>;
export type RegisterResult = NonNullable<UserControllerRegisterUserResponse["data"]>;
export type WalletBalance = NonNullable<UserControllerGetWalletBalanceResponse["data"]>;
export type WalletTransactions = PageList<UserControllerGetWalletTransactionsResponse["data"]>;
export type UserConfigData = NonNullable<UserControllerGetUserConfigResponse["data"]>;

// 文章
export type ArticleList = PageList<ArticleControllerFindAllResponse["data"]>;
export type ArticleUserList = PageList<ArticleControllerFindByAuthorResponse["data"]>;
export type ArticleDetail = NonNullable<ArticleControllerFindOneResponse["data"]>;
export type ArticleSearchResult = PageList<ArticleControllerSearchResponse["data"]>;
export type ArticleRecommendations = NonNullable<ArticleControllerFindRecommendationsResponse["data"]>;
export type BrowseHistory = NonNullable<ArticleControllerGetBrowseHistoryResponse["data"]>;

// 角色与权限
export type RoleList = NonNullable<RoleControllerFindAllResponse["data"]>;
export type RoleDetail = NonNullable<RoleControllerFindOneResponse["data"]>;
export type RolePaginated = PageList<RoleControllerFindWithPaginationResponse["data"]>;
export type PermissionList = PermissionControllerFindAllResponse;

// 分类与标签
export type CategoryList = PageList<CategoryControllerFindAllResponse["data"]>;
export type CategoryDetail = NonNullable<CategoryControllerFindOneResponse["data"]>;
export type TagList = PageList<TagControllerFindAllResponse["data"]>;
export type TagDetail = NonNullable<TagControllerFindOneResponse["data"]>;

// 装饰
export type DecorationList = PageList<DecorationControllerFindAllResponse["data"]>;
export type DecorationDetail = NonNullable<DecorationControllerFindOneResponse["data"]>;
export type MyDecorations = PageList<DecorationControllerGetMyDecorationsResponse["data"]>;
export type CurrentDecorations = NonNullable<DecorationControllerGetCurrentDecorationsResponse["data"]>;

// 消息
export type MessageList = PageList<MessageControllerFindAllResponse["data"]>;
export type MessageDetail = NonNullable<MessageControllerFindOneResponse["data"]>;
export type UnreadCount = NonNullable<MessageControllerGetUnreadCountResponse["data"]>;

// 配置
export type ConfigList = NonNullable<ConfigControllerFindAllResponse["data"]>;
export type ConfigByGroup = NonNullable<ConfigControllerFindByGroupResponse["data"]>;
export type PublicConfigs = NonNullable<ConfigControllerGetPublicConfigsResponse["data"]>;
export type AdvertisementConfig = NonNullable<ConfigControllerGetAdvertisementConfigResponse["data"]>;

// 上传
export type UploadList = UploadControllerFindAllResponse;
export type UploadResultData = UploadControllerUploadFileResponse;

// Banner
export type BannerList = PageList<BannerControllerFindAllResponse["data"]>;
export type BannerDetail = NonNullable<BannerControllerFindOneResponse["data"]>;
export type ActiveBanners = NonNullable<BannerControllerFindActiveResponse["data"]>;

// 举报
export type ReportList = FirstResponse<ReportControllerFindAllResponses>;
export type ReportDetail = FirstResponse<ReportControllerFindOneResponses>;
export type ReportStatistics = FirstResponse<ReportControllerGetStatisticsResponses>;

// 评论
export type AllComments = PageList<CommentControllerFindAllResponse["data"]>;
// findOne 现在回单个评论，界面里各处 CommentList 都是数组语义
export type CommentList = AllComments;
export type UserCommentList = PageList<CommentControllerGetUserCommentsResponse["data"]>;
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
