import {
  ROAST_LEVELS,
  type RoastLevel,
} from "@/lib/constants";

export const ADMIN_PRODUCTS_PAGE_SIZE = 20;
export const ADMIN_PRODUCT_KEYWORD_MAX_LENGTH = 50;

export const ADMIN_PRODUCT_STATUSES = ["ALL", "ACTIVE", "INACTIVE"] as const;
export type AdminProductStatus = (typeof ADMIN_PRODUCT_STATUSES)[number];

export const ADMIN_PRODUCT_STATUS_LABELS: Record<AdminProductStatus, string> = {
  ALL: "全部状态",
  ACTIVE: "已上架",
  INACTIVE: "已下架",
};

export type AdminProductFilters = {
  q: string;
  status: AdminProductStatus;
  roast: RoastLevel | null;
  page: number;
};

export type AdminProductSearchParams = Record<
  string,
  string | string[] | undefined
>;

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

/** 解析后台商品列表的搜索/筛选/分页参数，非法值回退为默认值。 */
export function parseAdminProductFilters(
  searchParams: AdminProductSearchParams,
): AdminProductFilters {
  const q = firstValue(searchParams.q)
    .trim()
    .slice(0, ADMIN_PRODUCT_KEYWORD_MAX_LENGTH);

  const rawStatus = firstValue(searchParams.status).trim();
  const status = ADMIN_PRODUCT_STATUSES.includes(rawStatus as AdminProductStatus)
    ? (rawStatus as AdminProductStatus)
    : "ALL";

  const rawRoast = firstValue(searchParams.roast).trim();
  const roast = ROAST_LEVELS.includes(rawRoast as RoastLevel)
    ? (rawRoast as RoastLevel)
    : null;

  const page = parsePage(firstValue(searchParams.page));

  return { q, status, roast, page };
}

export function hasActiveAdminProductFilters(
  filters: AdminProductFilters,
): boolean {
  return (
    filters.q.length > 0 ||
    filters.status !== "ALL" ||
    filters.roast !== null
  );
}

export type AdminPagination = {
  total: number;
  page: number;
  totalPages: number;
  skip: number;
  take: number;
  from: number;
  to: number;
};

/** 计算分页区间；页码越界时收敛到 [1, totalPages]。 */
export function getAdminPagination(
  total: number,
  requestedPage: number,
): AdminPagination {
  const safeTotal =
    Number.isSafeInteger(total) && total > 0 ? total : 0;
  const totalPages = Math.max(
    1,
    Math.ceil(safeTotal / ADMIN_PRODUCTS_PAGE_SIZE),
  );
  const page = Math.min(
    Math.max(1, Math.floor(requestedPage) || 1),
    totalPages,
  );
  const skip = (page - 1) * ADMIN_PRODUCTS_PAGE_SIZE;
  const from = safeTotal === 0 ? 0 : skip + 1;
  const to = Math.min(skip + ADMIN_PRODUCTS_PAGE_SIZE, safeTotal);

  return {
    total: safeTotal,
    page,
    totalPages,
    skip,
    take: ADMIN_PRODUCTS_PAGE_SIZE,
    from,
    to,
  };
}

/** 生成后台商品列表链接，保留筛选条件并省略默认值。 */
export function buildAdminProductsHref(
  filters: Pick<AdminProductFilters, "q" | "status" | "roast">,
  page = 1,
): string {
  const params = new URLSearchParams();
  if (filters.q) {
    params.set("q", filters.q);
  }
  if (filters.status !== "ALL") {
    params.set("status", filters.status);
  }
  if (filters.roast) {
    params.set("roast", filters.roast);
  }
  if (page > 1) {
    params.set("page", String(page));
  }
  const query = params.toString();
  return query ? `/admin/products?${query}` : "/admin/products";
}
