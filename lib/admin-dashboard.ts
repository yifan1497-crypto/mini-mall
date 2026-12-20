import { prisma } from "@/lib/db";

export const LOW_STOCK_THRESHOLD = 5;

export type AdminDashboardStats = {
  totalOrders: number;
  totalSalesCents: number;
  pendingOrders: number;
  lowStockProducts: number;
};

/**
 * 后台经营看板统计（仅管理员页面调用，只读）：
 * - 累计订单数与模拟销售额均不含已取消订单；
 * - 待发货订单数为当前 PENDING_SHIPMENT 订单数量；
 * - 低库存商品数为全部商品中 stock <= 5 的数量。
 * 每次页面打开实时查询，与订单/商品数据保持一致。
 */
export async function getAdminDashboardStats(): Promise<AdminDashboardStats> {
  const nonCancelledWhere = { status: { not: "CANCELLED" as const } };

  const [totalOrders, salesAggregate, pendingOrders, lowStockProducts] =
    await Promise.all([
      prisma.order.count({ where: nonCancelledWhere }),
      prisma.order.aggregate({
        where: nonCancelledWhere,
        _sum: { totalCents: true },
      }),
      prisma.order.count({ where: { status: "PENDING_SHIPMENT" } }),
      prisma.product.count({
        where: { stock: { lte: LOW_STOCK_THRESHOLD } },
      }),
    ]);

  return {
    totalOrders,
    totalSalesCents: salesAggregate._sum.totalCents ?? 0,
    pendingOrders,
    lowStockProducts,
  };
}
