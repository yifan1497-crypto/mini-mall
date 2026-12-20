export const ADMIN_PAGE_SIZE = 20;

export type AdminPagination = {
  total: number;
  page: number;
  totalPages: number;
  skip: number;
  take: number;
  from: number;
  to: number;
};

/** 计算后台列表分页区间；页码越界时收敛到 [1, totalPages]。 */
export function getAdminPagination(
  total: number,
  requestedPage: number,
): AdminPagination {
  const safeTotal =
    Number.isSafeInteger(total) && total > 0 ? total : 0;
  const totalPages = Math.max(1, Math.ceil(safeTotal / ADMIN_PAGE_SIZE));
  const page = Math.min(
    Math.max(1, Math.floor(requestedPage) || 1),
    totalPages,
  );
  const skip = (page - 1) * ADMIN_PAGE_SIZE;
  const from = safeTotal === 0 ? 0 : skip + 1;
  const to = Math.min(skip + ADMIN_PAGE_SIZE, safeTotal);

  return {
    total: safeTotal,
    page,
    totalPages,
    skip,
    take: ADMIN_PAGE_SIZE,
    from,
    to,
  };
}
