import type { Prisma } from "@/lib/generated/prisma/client";
import { getAdminPagination, type AdminPagination } from "@/lib/admin-pagination";
import type { AdminUserFilters } from "@/lib/admin-users";
import { prisma } from "@/lib/db";

export type AdminUserListItem = {
  id: string;
  name: string;
  email: string;
  createdAt: Date;
  orderCount: number;
  totalSpentCents: number;
};

/**
 * 后台用户列表（仅管理员调用，只读）：按昵称/邮箱搜索、注册时间倒序、每页 20 条。
 * 显式 select 仅取展示字段与订单计数，不查询密码、会话、账户或角色写入字段。
 * 累计消费仅统计非“已取消”订单；订单数为该用户全部订单数量。
 */
export async function getAdminUsersPage(
  filters: AdminUserFilters,
): Promise<{ users: AdminUserListItem[]; pagination: AdminPagination }> {
  const where: Prisma.UserWhereInput = filters.q
    ? {
        OR: [
          { name: { contains: filters.q, mode: "insensitive" } },
          { email: { contains: filters.q, mode: "insensitive" } },
        ],
      }
    : {};

  const total = await prisma.user.count({ where });
  const pagination = getAdminPagination(total, filters.page);

  if (pagination.total === 0) {
    return { users: [], pagination };
  }

  const rows = await prisma.user.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    skip: pagination.skip,
    take: pagination.take,
    select: {
      id: true,
      name: true,
      email: true,
      createdAt: true,
      _count: { select: { orders: true } },
    },
  });

  const userIds = rows.map((row) => row.id);
  const sums = await prisma.order.groupBy({
    by: ["userId"],
    where: {
      userId: { in: userIds },
      status: { not: "CANCELLED" },
    },
    _sum: { totalCents: true },
  });
  const spentByUser = new Map(
    sums.map((sum) => [sum.userId, sum._sum.totalCents ?? 0]),
  );

  const users = rows.map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    createdAt: row.createdAt,
    orderCount: row._count.orders,
    totalSpentCents: spentByUser.get(row.id) ?? 0,
  }));

  return { users, pagination };
}
