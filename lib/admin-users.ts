export const ADMIN_USER_KEYWORD_MAX_LENGTH = 254;

export type AdminUserFilters = {
  q: string;
  page: number;
};

export type AdminUserSearchParams = Record<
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

/** 解析后台用户列表的搜索/分页参数，非法值回退为默认值。 */
export function parseAdminUserFilters(
  searchParams: AdminUserSearchParams,
): AdminUserFilters {
  const q = firstValue(searchParams.q)
    .trim()
    .slice(0, ADMIN_USER_KEYWORD_MAX_LENGTH);

  return {
    q,
    page: parsePage(firstValue(searchParams.page)),
  };
}

export function hasActiveAdminUserFilters(filters: AdminUserFilters): boolean {
  return filters.q.length > 0;
}

/** 生成后台用户列表链接，保留搜索词并省略默认页码。 */
export function buildAdminUsersHref(
  filters: Pick<AdminUserFilters, "q">,
  page = 1,
): string {
  const params = new URLSearchParams();
  if (filters.q) {
    params.set("q", filters.q);
  }
  if (page > 1) {
    params.set("page", String(page));
  }
  const query = params.toString();
  return query ? `/admin/users?${query}` : "/admin/users";
}
