import type { Prisma } from "@/lib/generated/prisma/client";
import { getAdminPagination, type AdminPagination } from "@/lib/admin-pagination";
import {
  getAdminOrderCreatedAtRange,
  type AdminOrderFilters,
} from "@/lib/admin-orders";
import { prisma } from "@/lib/db";

const orderItemSelect = {
  id: true,
  productId: true,
  productName: true,
  productSpec: true,
  unitPriceCents: true,
  imageUrl: true,
  quantity: true,
  lineTotalCents: true,
} as const;

/** 当前用户的订单列表（创建时间倒序，同一时间按 id 倒序保证稳定）。 */
export async function getOrdersForUser(userId: string) {
  return prisma.order.findMany({
    where: { userId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      orderNo: true,
      status: true,
      totalCents: true,
      createdAt: true,
      items: {
        orderBy: { productId: "asc" },
        select: {
          id: true,
          productName: true,
          imageUrl: true,
          quantity: true,
        },
      },
    },
  });
}

/**
 * 按订单 id + 当前用户查询订单详情与商品快照。
 * 不存在或不属于当前用户统一返回 null（调用方渲染 404，不泄露订单是否存在）。
 */
export async function getOrderForUser(userId: string, orderId: string) {
  if (!orderId) {
    return null;
  }

  return prisma.order.findFirst({
    where: { id: orderId, userId },
    select: {
      id: true,
      orderNo: true,
      status: true,
      recipientName: true,
      recipientPhone: true,
      address: true,
      subtotalCents: true,
      shippingCents: true,
      taxCents: true,
      totalCents: true,
      paymentMethod: true,
      createdAt: true,
      items: {
        orderBy: { productId: "asc" },
        select: orderItemSelect,
      },
    },
  });
}

/**
 * 后台订单列表（仅管理员调用）：按订单号/顾客邮箱搜索、状态与上海自然日筛选，
 * 创建时间倒序，每页 20 条。显式 select 不包含任何密码或幂等键字段。
 */
export async function getAdminOrdersPage(
  filters: AdminOrderFilters,
): Promise<{
  orders: Array<{
    id: string;
    orderNo: string;
    status: string;
    totalCents: number;
    createdAt: Date;
    user: { email: string };
  }>;
  pagination: AdminPagination;
}> {
  const createdAt = getAdminOrderCreatedAtRange(filters);
  const where: Prisma.OrderWhereInput = {
    ...(filters.status !== "ALL" ? { status: filters.status } : {}),
    ...(createdAt ? { createdAt } : {}),
    ...(filters.q
      ? {
          OR: [
            { orderNo: { contains: filters.q, mode: "insensitive" } },
            {
              user: {
                email: { contains: filters.q, mode: "insensitive" },
              },
            },
          ],
        }
      : {}),
  };

  const total = await prisma.order.count({ where });
  const pagination = getAdminPagination(total, filters.page);

  if (pagination.total === 0) {
    return { orders: [], pagination };
  }

  const orders = await prisma.order.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: pagination.skip,
    take: pagination.take,
    select: {
      id: true,
      orderNo: true,
      status: true,
      totalCents: true,
      createdAt: true,
      user: { select: { email: true } },
    },
  });

  return { orders, pagination };
}

/**
 * 后台订单详情（仅管理员调用）：包含商品快照、收货信息、金额、状态、
 * 顾客邮箱与昵称；不查询密码、会话或幂等键。
 */
export async function getAdminOrderDetail(orderId: string) {
  if (!orderId) {
    return null;
  }

  return prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      orderNo: true,
      status: true,
      recipientName: true,
      recipientPhone: true,
      address: true,
      subtotalCents: true,
      shippingCents: true,
      taxCents: true,
      totalCents: true,
      paymentMethod: true,
      createdAt: true,
      user: { select: { name: true, email: true } },
      items: {
        orderBy: { productId: "asc" },
        select: orderItemSelect,
      },
    },
  });
}
