import { formatCompactNumber, formatDateYMD } from "@/lib";

export function getApiErrorStatus(error: unknown) {
  if (!error || typeof error !== "object") {
    return null;
  }

  const value = error as {
    status?: number;
    response?: { status?: number };
    error?: { status?: number };
  };

  return value.status || value.response?.status || value.error?.status || null;
}

/**
 * 解包后端分页响应。
 *
 * SDK（@hey-api/client-fetch）返回的是 `{ data, response }` 包装，
 * 其中 `data` 才是后端响应体 `{ code, message, data }`，
 * 列表数据实际落在 `body.data.data`（分页）或 `body.data`（纯数组）。
 *
 * 仓库里生成的 openapi 类型写的是 `data.list`，与线上不一致，
 * 因此这里逐层向下试探，兼容多种形态，避免列表恒为空。
 */
export function unwrapList<TResponse, TItem = unknown>(
  response: TResponse,
): TItem[] {
  const body = (response as { data?: unknown } | null | undefined)?.data;

  if (!body) {
    return [];
  }

  // body 本身就是数组（部分接口直接返回数组）
  if (Array.isArray(body)) {
    return body as TItem[];
  }

  if (typeof body !== "object") {
    return [];
  }

  const payload = (body as Record<string, unknown>).data;

  // body.data 是数组：{ code, message, data: T[] }
  if (Array.isArray(payload)) {
    return payload as TItem[];
  }

  if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>;

    // body.data.data 是数组：{ code, message, data: { data: T[], meta } }
    if (Array.isArray(record.data)) {
      return record.data as TItem[];
    }

    // body.data.list 是数组：openapi 声明的形态
    if (Array.isArray(record.list)) {
      return record.list as TItem[];
    }

    // body.data.items 是数组：认证申请等接口
    if (Array.isArray(record.items)) {
      return record.items as TItem[];
    }
  }

  return [];
}

/**
 * 解包分页元信息。
 *
 * 元信息可能位于 `body.data.meta`（分页接口）或 `body` 本身
 * （认证接口返回 `{ items, total, page, limit }`），
 * 字段名同时兼容 snake_case 与 camelCase。
 */
export function unwrapPageMeta(response: unknown) {
  const body = (response as { data?: unknown })?.data as
    | Record<string, unknown>
    | undefined;

  const payload = body?.data;
  const meta =
    payload && typeof payload === "object" && !Array.isArray(payload)
      ? ((payload as Record<string, unknown>).meta as
          | Record<string, unknown>
          | undefined)
      : undefined;

  const source = meta && typeof meta === "object" ? meta : (body ?? {});
  const total = Number(source.total);
  const totalPages = Number(source.totalPages ?? source.total_pages);

  return {
    total: Number.isFinite(total) ? total : 0,
    totalPages: Number.isFinite(totalPages) && totalPages > 0 ? totalPages : 1,
  };
}


export function formatDashboardDate(value?: string | null) {
  if (!value) {
    return "-";
  }

  return formatDateYMD(value);
}

export function getStatusLabel(
  dictionary: Record<string, string>,
  value?: string | boolean | null,
) {
  if (typeof value === "boolean") {
    return value ? dictionary.public : dictionary.private;
  }

  if (!value) {
    return "-";
  }

  // 后端返回大写枚举（PUBLISHED / INACTIVE），字典里也存了部分小写键（active / public），
  // 因此大小写两种写法都要尝试，不能命中时再回退原始值。
  return (
    dictionary[value] ||
    dictionary[String(value).toUpperCase()] ||
    dictionary[String(value).toLowerCase()] ||
    value
  );
}

export function getStatusClassName(value?: string | boolean | null) {
  const normalized =
    typeof value === "boolean"
      ? value
        ? "public"
        : "private"
      : String(value || "").toUpperCase();

  if (normalized === "PUBLISHED" || normalized === "PAID" || normalized === "ACTIVE") {
    return "bg-success/10 text-success";
  }

  if (normalized === "PENDING" || normalized === "PROCESSING" || normalized === "DRAFT") {
    return "bg-warning/10 text-warning";
  }

  if (
    normalized === "CANCELLED" ||
    normalized === "REFUNDED" ||
    normalized === "REJECTED" ||
    normalized === "DELETED" ||
    normalized === "INACTIVE" ||
    normalized === "PRIVATE"
  ) {
    return "bg-danger/10 text-danger";
  }

  if (normalized === "UNDER_REVIEW") {
    return "bg-info/10 text-info";
  }

  if (normalized === "APPROVED") {
    return "bg-success/10 text-success";
  }

  if (normalized === "REVOKED") {
    return "bg-muted text-muted-foreground";
  }

  if (normalized === "RESOLVED" || normalized === "PUBLIC") {
    return "bg-info/10 text-info";
  }

  return "bg-muted text-muted-foreground";
}

export function getRoleLabels(
  roles?: Array<{ displayName?: string; name?: string }> | null,
) {
  return (roles || [])
    .map((role) => role.name||role.displayName)
    .filter((value): value is string => Boolean(value));
}

export function looksLikeAdminRole(
  roles?: Array<{ displayName?: string; name?: string }> | null,
) {
  return getRoleLabels(roles).some((role) =>
    /admin|root|super|manage|运营|管理|super-admin/i.test(role),
  );
}

export function compactText(value?: string | null, maxLength = 72) {
  if (!value) {
    return "-";
  }

  const normalized = value.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) {
    return normalized;
  }

  return `${normalized.slice(0, maxLength)}...`;
}

export function formatDashboardCount(value: number | null | undefined, locale?: string) {
  return formatCompactNumber(value, {
    locale,
    labels: {
      thousand: locale?.startsWith("zh") ? "千" : "k",
      tenThousand: locale?.startsWith("zh") ? "万" : undefined,
      hundredMillion: locale?.startsWith("zh") ? "亿" : undefined,
      million: locale?.startsWith("zh") ? undefined : "m",
      billion: locale?.startsWith("zh") ? undefined : "b",
    },
  });
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function normalizeUnknownListResponse(value: unknown) {
  if (!isRecord(value)) {
    return { data: [] as Record<string, unknown>[], total: 0, totalPages: 1 };
  }

  const rootData = isRecord(value.data) ? value.data : null;
  const nestedData = rootData && isRecord(rootData.data) ? rootData.data : null;
  const rows = nestedData?.data;
  const meta = nestedData && isRecord(nestedData.meta) ? nestedData.meta : null;

  return {
    data: Array.isArray(rows)
      ? rows.filter(isRecord)
      : rootData && Array.isArray(rootData.data)
        ? rootData.data.filter(isRecord)
        : [],
    total:
      typeof meta?.total === "number"
        ? meta.total
        : Array.isArray(rows)
          ? rows.length
          : 0,
    totalPages:
      typeof meta?.totalPages === "number"
        ? meta.totalPages
        : 1,
  };
}

export function normalizePendingOrderNos(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item) => {
      if (typeof item === "string") {
        return item;
      }

      if (isRecord(item)) {
        // 后端 DtoOrderDto 返回 snake_case 的 order_no
        const orderNo = item.order_no ?? item.orderNo;
        if (typeof orderNo === "string" && orderNo) {
          return orderNo;
        }
      }

      return null;
    })
    .filter((item): item is string => Boolean(item));
}

export function getStringField(record: Record<string, unknown>, key: string) {
  const value = record[key];
  return typeof value === "string" ? value : "";
}

export function getNumberField(record: Record<string, unknown>, key: string) {
  const value = record[key];
  return typeof value === "number" ? value : 0;
}

export function getBooleanField(record: Record<string, unknown>, key: string) {
  const value = record[key];
  return typeof value === "boolean" ? value : false;
}
