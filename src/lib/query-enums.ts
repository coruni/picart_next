// 后端补进 spec 的 query enum 是小写，前端 UI 一直用大写，查询前统一收口到这里。

const DECORATION_TYPES = {
  AVATAR_FRAME: "avatar_frame",
  COMMENT_BUBBLE: "comment_bubble",
  ACHIEVEMENT_BADGE: "achievement_badge",
} as const;

export type DecorationQueryType =
  (typeof DECORATION_TYPES)[keyof typeof DECORATION_TYPES];

const DECORATION_QUERY_VALUES = Object.values(
  DECORATION_TYPES,
) as string[];

export function toDecorationQueryType(
  value: unknown,
): DecorationQueryType | undefined {
  if (typeof value !== "string") return undefined;
  if (DECORATION_QUERY_VALUES.includes(value)) {
    return value as DecorationQueryType;
  }
  return DECORATION_TYPES[value as keyof typeof DECORATION_TYPES];
}

export type ActiveStatus = "active" | "inactive";

export function toActiveStatus(value: unknown): ActiveStatus | undefined {
  const normalized = typeof value === "string" ? value.toLowerCase() : "";
  return normalized === "active" || normalized === "inactive"
    ? normalized
    : undefined;
}

const REPORT_STATUSES = {
  PENDING: "pending",
  PROCESSING: "pending",
  RESOLVED: "approved",
  REJECTED: "rejected",
} as const;

export type ReportQueryStatus = "pending" | "approved" | "rejected";

const REPORT_QUERY_STATUSES = Object.values(REPORT_STATUSES) as string[];

// 后端查询只有三态，UI 的四态先按「未结案 / 已结案」归过去，见 docs/api-compat.md
export function toReportQueryStatus(
  value: unknown,
): ReportQueryStatus | undefined {
  if (typeof value !== "string") return undefined;
  const normalized = value.toLowerCase();
  if (REPORT_QUERY_STATUSES.includes(normalized)) {
    return normalized as ReportQueryStatus;
  }
  return REPORT_STATUSES[value.toUpperCase() as keyof typeof REPORT_STATUSES];
}

const REPORT_TYPES = {
  USER: "user",
  ARTICLE: "article",
  COMMENT: "comment",
} as const;

export type ReportQueryType = "article" | "comment" | "user";

const REPORT_QUERY_TYPES = Object.values(REPORT_TYPES) as string[];

export function toReportQueryType(
  value: unknown,
): ReportQueryType | undefined {
  if (typeof value !== "string") return undefined;
  const normalized = value.toLowerCase();
  if (REPORT_QUERY_TYPES.includes(normalized)) {
    return normalized as ReportQueryType;
  }
  return REPORT_TYPES[value.toUpperCase() as keyof typeof REPORT_TYPES];
}

export type CertificationQueryType = "personal" | "enterprise";

export function toCertificationQueryType(
  value: unknown,
): CertificationQueryType | undefined {
  const normalized = typeof value === "string" ? value.toLowerCase() : "";
  return normalized === "personal" || normalized === "enterprise"
    ? normalized
    : undefined;
}
