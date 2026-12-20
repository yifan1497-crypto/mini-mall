export const ADMIN_ORDER_KEYWORD_MAX_LENGTH = 254;

export const ADMIN_ORDER_STATUSES = [
  "PENDING_SHIPMENT",
  "SHIPPED",
  "COMPLETED",
  "CANCELLED",
] as const;

export type AdminOrderStatus = (typeof ADMIN_ORDER_STATUSES)[number];

export const ADMIN_ORDER_STATUS_FILTERS = [
  "ALL",
  ...ADMIN_ORDER_STATUSES,
] as const;

export type AdminOrderStatusFilter =
  (typeof ADMIN_ORDER_STATUS_FILTERS)[number];

export const ADMIN_ORDER_ALL_STATUS_LABEL = "全部状态";

export type AdminOrderStatusActionState =
  | { status: "idle" }
  | { status: "error"; message: string };

export type AdminOrderFilters = {
  q: string;
  status: AdminOrderStatusFilter;
  from: string | null;
  to: string | null;
  page: number;
};

export type AdminOrderSearchParams = Record<
  string,
  string | string[] | undefined
>;

const SHANGHAI_UTC_OFFSET = "+08:00";
const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function firstValue(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }
  return value ?? "";
}

function parsePage(value: string): number {
  if (!/^\d+$/.test(value.trim())) {
    return 1;
  }
  const parsed = Number.parseInt(value.trim(), 10);
  return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : 1;
}

/** 校验 YYYY-MM-DD 是否为真实存在的日历日期，合法时返回规范化字符串。 */
export function parseAdminOrderDateKey(raw: string): string | null {
  const value = raw.trim();
  const match = DATE_KEY_PATTERN.exec(value);
  if (!match) {
    return null;
  }

  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  if (year < 1000) {
    return null;
  }

  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return value;
}

/** 解析后台订单列表的搜索/筛选/分页参数，非法值回退为默认值。 */
export function parseAdminOrderFilters(
  searchParams: AdminOrderSearchParams,
): AdminOrderFilters {
  const q = firstValue(searchParams.q)
    .trim()
    .slice(0, ADMIN_ORDER_KEYWORD_MAX_LENGTH);

  const rawStatus = firstValue(searchParams.status).trim();
  const status = ADMIN_ORDER_STATUS_FILTERS.includes(
    rawStatus as AdminOrderStatusFilter,
  )
    ? (rawStatus as AdminOrderStatusFilter)
    : "ALL";

  const from = parseAdminOrderDateKey(firstValue(searchParams.from));
  const to = parseAdminOrderDateKey(firstValue(searchParams.to));
  const validRange = from && to && from > to;

  const page = parsePage(firstValue(searchParams.page));

  return {
    q,
    status,
    from: validRange ? null : from,
    to: validRange ? null : to,
    page,
  };
}

/**
 * 把 Asia/Shanghai 自然日闭区间转换为 UTC 时间范围：
 * 起始日 00:00:00+08:00 <= createdAt < 结束日次日 00:00:00+08:00。
 */
export function getAdminOrderCreatedAtRange(
  filters: Pick<AdminOrderFilters, "from" | "to">,
): { gte?: Date; lt?: Date } | null {
  const from = filters.from ? parseAdminOrderDateKey(filters.from) : null;
  const to = filters.to ? parseAdminOrderDateKey(filters.to) : null;

  if ((filters.from && !from) || (filters.to && !to)) {
    return null;
  }
  if (from && to && from > to) {
    return null;
  }
  if (!from && !to) {
    return null;
  }

  const range: { gte?: Date; lt?: Date } = {};
  if (from) {
    range.gte = new Date(`${from}T00:00:00${SHANGHAI_UTC_OFFSET}`);
  }
  if (to) {
    const endStart = new Date(`${to}T00:00:00${SHANGHAI_UTC_OFFSET}`);
    range.lt = new Date(endStart.getTime() + DAY_MS);
  }
  return range;
}

export function hasActiveAdminOrderFilters(
  filters: AdminOrderFilters,
): boolean {
  return (
    filters.q.length > 0 ||
    filters.status !== "ALL" ||
    filters.from !== null ||
    filters.to !== null
  );
}

/** 生成后台订单列表链接，保留筛选条件并省略默认值。 */
export function buildAdminOrdersHref(
  filters: Pick<AdminOrderFilters, "q" | "status" | "from" | "to">,
  page = 1,
): string {
  const params = new URLSearchParams();
  if (filters.q) {
    params.set("q", filters.q);
  }
  if (filters.status !== "ALL") {
    params.set("status", filters.status);
  }
  if (filters.from) {
    params.set("from", filters.from);
  }
  if (filters.to) {
    params.set("to", filters.to);
  }
  if (page > 1) {
    params.set("page", String(page));
  }
  const query = params.toString();
  return query ? `/admin/orders?${query}` : "/admin/orders";
}
