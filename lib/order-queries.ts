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
