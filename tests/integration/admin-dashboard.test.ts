import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  getAdminDashboardStats,
  LOW_STOCK_THRESHOLD,
  type AdminDashboardStats,
} from "@/lib/admin-dashboard";
import { prisma } from "@/lib/db";

const RUN_ID = `admin-dashboard-test-${Date.now()}`;
const userIds: string[] = [];
const orderIds: string[] = [];
const productIds: string[] = [];
let orderCounter = 0;

let baseline: AdminDashboardStats;
let userId: string;
let productId: string;

async function createProduct(label: string, stock: number, isActive = true) {
  const product = await prisma.product.create({
    data: {
      slug: `${RUN_ID}-${label}`.toLowerCase(),
      name: `看板测试咖啡 ${label}`,
      origin: "云南",
      process: "WASHED",
      roast: "LIGHT",
      flavorTags: ["测试"],
      weightGrams: 200,
      priceCents: 5800,
      stock,
      description: "看板聚合口径集成测试临时商品",
      imageUrl: "/images/products/yunnan-baoshan-honey.webp",
      isActive,
      isFeatured: false,
    },
  });
  productIds.push(product.id);
  return product;
}

async function createOrder(input: {
  label: string;
  status: "PENDING_SHIPMENT" | "SHIPPED" | "COMPLETED" | "CANCELLED";
  totalCents: number;
  withItem?: boolean;
}) {
  const id = `${RUN_ID}-order-${input.label}`;
  orderIds.push(id);
  orderCounter += 1;
  const orderNo = `MM20991620${String(orderCounter).padStart(4, "0")}`;
  await prisma.order.create({
    data: {
      id,
      orderNo,
      userId,
      status: input.status,
      recipientName: "看板测试收货人",
      recipientPhone: "13800138000",
      address: "云南省保山市隆阳区看板测试路 1 号",
      subtotalCents: input.totalCents,
      shippingCents: 0,
      taxCents: 0,
      totalCents: input.totalCents,
      paymentMethod: "MOCK",
      idempotencyKey: randomUUID(),
      ...(input.withItem
        ? {
            items: {
              create: {
                productId,
                productName: "看板测试快照",
                productSpec: "200g",
                unitPriceCents: input.totalCents,
                imageUrl: "/images/products/yunnan-baoshan-honey.webp",
                quantity: 1,
                lineTotalCents: input.totalCents,
              },
            },
          }
        : {}),
    },
  });
}

beforeAll(async () => {
  baseline = await getAdminDashboardStats();

  userId = `${RUN_ID}-user`;
  userIds.push(userId);
  await prisma.user.create({
    data: {
      id: userId,
      name: "看板测试用户",
      email: `${userId}@example.com`,
      emailVerified: false,
      role: "USER",
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  });

  // 低库存边界：5 和 0 计入，6 不计入；已下架但库存 5 也计入“全部商品”。
  const low5 = await createProduct("low5", LOW_STOCK_THRESHOLD);
  productId = low5.id;
  await createProduct("zero", 0);
  await createProduct("normal", LOW_STOCK_THRESHOLD + 1);
  await createProduct("inactive-low5", LOW_STOCK_THRESHOLD, false);

  await createOrder({
    label: "pending",
    status: "PENDING_SHIPMENT",
    totalCents: 5800,
    withItem: true,
  });
  await createOrder({
    label: "shipped",
    status: "SHIPPED",
    totalCents: 6800,
  });
  await createOrder({
    label: "completed",
    status: "COMPLETED",
    totalCents: 8800,
  });
  await createOrder({
    label: "cancelled",
    status: "CANCELLED",
    totalCents: 9900,
  });
});

afterAll(async () => {
  if (orderIds.length > 0) {
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
  }
  if (productIds.length > 0) {
    await prisma.product.deleteMany({ where: { id: { in: productIds } } });
  }
  if (userIds.length > 0) {
    await prisma.session.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.account.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  }
  await prisma.$disconnect();
});

describe("后台数据看板聚合口径（M5-09）", () => {
  it("累计订单数与模拟销售额排除已取消；待发货与低库存按定义统计", async () => {
    const stats = await getAdminDashboardStats();

    expect(stats.totalOrders - baseline.totalOrders).toBe(3);
    expect(stats.totalSalesCents - baseline.totalSalesCents).toBe(
      5800 + 6800 + 8800,
    );
    expect(stats.pendingOrders - baseline.pendingOrders).toBe(1);
    expect(stats.lowStockProducts - baseline.lowStockProducts).toBe(3);

    expect(Number.isSafeInteger(stats.totalOrders)).toBe(true);
    expect(Number.isSafeInteger(stats.totalSalesCents)).toBe(true);
    expect(stats.totalSalesCents).toBeGreaterThanOrEqual(0);
  });

  it("订单全部取消时不增加累计订单数与销售额，也不计入待发货", async () => {
    const before = await getAdminDashboardStats();

    const cancelledId = `${RUN_ID}-order-only-cancelled`;
    orderIds.push(cancelledId);
    orderCounter += 1;
    await prisma.order.create({
      data: {
        id: cancelledId,
        orderNo: `MM20991620${String(orderCounter).padStart(4, "0")}`,
        userId,
        status: "CANCELLED",
        recipientName: "看板测试收货人",
        recipientPhone: "13800138000",
        address: "云南省保山市隆阳区看板测试路 1 号",
        subtotalCents: 12300,
        shippingCents: 0,
        taxCents: 0,
        totalCents: 12300,
        paymentMethod: "MOCK",
        idempotencyKey: randomUUID(),
      },
    });

    expect(await getAdminDashboardStats()).toEqual(before);
  });

  it("口径与数据库逐项统计一致（手工核对依据）", async () => {
    const stats = await getAdminDashboardStats();
    const [expectedOrders, expectedSales, expectedPending, expectedLow] =
      await Promise.all([
        prisma.order.count({ where: { status: { not: "CANCELLED" } } }),
        prisma.order.aggregate({
          where: { status: { not: "CANCELLED" } },
          _sum: { totalCents: true },
        }),
        prisma.order.count({ where: { status: "PENDING_SHIPMENT" } }),
        prisma.product.count({ where: { stock: { lte: 5 } } }),
      ]);
    expect(stats).toEqual({
      totalOrders: expectedOrders,
      totalSalesCents: expectedSales._sum.totalCents ?? 0,
      pendingOrders: expectedPending,
      lowStockProducts: expectedLow,
    });
  });
});
