import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { cancelOrderFromAdmin } from "@/lib/order-operations";

const RUN_ID = `admin-order-cancel-test-${Date.now()}`;
const userIds: string[] = [];
const orderIds: string[] = [];
const productIds: string[] = [];
let orderCounter = 0;

let userId: string;
let productA: { id: string; slug: string };
let productB: { id: string; slug: string };

async function createProduct(label: string, stock: number) {
  const product = await prisma.product.create({
    data: {
      slug: `${RUN_ID}-${label}`.toLowerCase(),
      name: `取消回补测试咖啡 ${label}`,
      origin: "云南",
      process: "WASHED",
      roast: "LIGHT",
      flavorTags: ["测试"],
      weightGrams: 200,
      priceCents: 5800,
      stock,
      description: "取消订单回补库存集成测试临时商品",
      imageUrl: "/images/products/yunnan-baoshan-honey.webp",
      isActive: true,
      isFeatured: false,
    },
  });
  productIds.push(product.id);
  return { id: product.id, slug: product.slug };
}

async function createOrder(
  label: string,
  status: "PENDING_SHIPMENT" | "SHIPPED" | "COMPLETED" | "CANCELLED",
  items: Array<{ productId: string; quantity: number; unitPriceCents?: number }>,
) {
  const id = `${RUN_ID}-order-${label}`;
  orderIds.push(id);
  orderCounter += 1;
  const orderNo = `MM20991420${String(orderCounter).padStart(4, "0")}`;
  const snapshots = items.map((item) => {
    const unitPriceCents = item.unitPriceCents ?? 5800;
    const lineTotalCents = unitPriceCents * item.quantity;
    return {
      productId: item.productId,
      productName: "取消回补快照咖啡",
      productSpec: "200g",
      unitPriceCents,
      imageUrl: "/images/products/yunnan-baoshan-honey.webp",
      quantity: item.quantity,
      lineTotalCents,
    };
  });
  const totalCents = snapshots.reduce(
    (sum, item) => sum + item.lineTotalCents,
    0,
  );

  await prisma.order.create({
    data: {
      id,
      orderNo,
      userId,
      status,
      recipientName: `取消测试-${label}`,
      recipientPhone: "13800138000",
      address: "云南省保山市隆阳区取消测试路 1 号",
      subtotalCents: totalCents,
      shippingCents: 0,
      taxCents: 0,
      totalCents,
      paymentMethod: "MOCK",
      idempotencyKey: randomUUID(),
      items: { create: snapshots },
    },
  });
  return id;
}

async function stockOf(product: { id: string }, id = product.id) {
  return (
    await prisma.product.findUniqueOrThrow({
      where: { id },
      select: { stock: true },
    })
  ).stock;
}

beforeAll(async () => {
  userId = `${RUN_ID}-user`;
  userIds.push(userId);
  await prisma.user.create({
    data: {
      id: userId,
      name: "取消订单测试用户",
      email: `${userId}@example.com`,
      emailVerified: false,
      role: "USER",
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  });
  productA = await createProduct("a", 10);
  productB = await createProduct("b", 20);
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

describe("后台取消订单与库存回补（M5-07）", () => {
  it("取消待发货订单：状态改为已取消，按订单项数量回补库存，快照与金额不变", async () => {
    const orderId = await createOrder("valid", "PENDING_SHIPMENT", [
      { productId: productA.id, quantity: 2 },
      { productId: productB.id, quantity: 3, unitPriceCents: 6800 },
    ]);
    const stockABefore = await stockOf(productA);
    const stockBBefore = await stockOf(productB);

    const result = await cancelOrderFromAdmin(orderId);
    expect(result).toEqual({
      ok: true,
      order: {
        id: orderId,
        previousStatus: "PENDING_SHIPMENT",
        status: "CANCELLED",
      },
    });

    const saved = await prisma.order.findUniqueOrThrow({
      where: { id: orderId },
      include: { items: { orderBy: { productId: "asc" } } },
    });
    expect(saved.status).toBe("CANCELLED");
    expect(saved.recipientName).toBe("取消测试-valid");
    expect(saved.totalCents).toBe(2 * 5800 + 3 * 6800);
    expect(saved.items).toHaveLength(2);
    expect(saved.items.map((item) => item.quantity)).toEqual([2, 3]);
    expect(saved.items.map((item) => item.productName)).toEqual([
      "取消回补快照咖啡",
      "取消回补快照咖啡",
    ]);

    expect(await stockOf(productA)).toBe(stockABefore + 2);
    expect(await stockOf(productB)).toBe(stockBBefore + 3);
  });

  it("重复取消被拒绝，库存只回补一次", async () => {
    const orderId = await createOrder("repeat", "PENDING_SHIPMENT", [
      { productId: productA.id, quantity: 1 },
    ]);
    const stockBefore = await stockOf(productA);

    expect((await cancelOrderFromAdmin(orderId)).ok).toBe(true);
    expect(await stockOf(productA)).toBe(stockBefore + 1);

    expect(await cancelOrderFromAdmin(orderId)).toEqual({
      ok: false,
      formError: "当前状态为“已取消”，只有待发货订单可以取消。",
    });
    expect(await stockOf(productA)).toBe(stockBefore + 1);
  });

  it("并发取消同一订单只有一个成功，库存只回补一次", async () => {
    const orderId = await createOrder("race", "PENDING_SHIPMENT", [
      { productId: productA.id, quantity: 2 },
    ]);
    const stockBefore = await stockOf(productA);

    const results = await Promise.all([
      cancelOrderFromAdmin(orderId),
      cancelOrderFromAdmin(orderId),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok)).toHaveLength(1);
    expect(await stockOf(productA)).toBe(stockBefore + 2);
    expect(
      (await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status,
    ).toBe("CANCELLED");
  });

  it("已发货/已完成/已取消订单不可取消且不回补库存", async () => {
    const shippedId = await createOrder("shipped", "SHIPPED", [
      { productId: productA.id, quantity: 1 },
    ]);
    const completedId = await createOrder("completed", "COMPLETED", [
      { productId: productA.id, quantity: 1 },
    ]);
    const cancelledId = await createOrder("cancelled", "CANCELLED", [
      { productId: productA.id, quantity: 1 },
    ]);
    const stockBefore = await stockOf(productA);

    expect(await cancelOrderFromAdmin(shippedId)).toEqual({
      ok: false,
      formError: "当前状态为“已发货”，只有待发货订单可以取消。",
    });
    expect(await cancelOrderFromAdmin(completedId)).toEqual({
      ok: false,
      formError: "当前状态为“已完成”，只有待发货订单可以取消。",
    });
    expect(await cancelOrderFromAdmin(cancelledId)).toEqual({
      ok: false,
      formError: "当前状态为“已取消”，只有待发货订单可以取消。",
    });
    expect(await stockOf(productA)).toBe(stockBefore);
    expect(
      (await prisma.order.findUniqueOrThrow({ where: { id: shippedId } }))
        .status,
    ).toBe("SHIPPED");
    expect(
      (await prisma.order.findUniqueOrThrow({ where: { id: completedId } }))
        .status,
    ).toBe("COMPLETED");
  });

  it("空 id 与不存在的订单返回明确错误且不改库存", async () => {
    const stockBefore = await stockOf(productA);
    expect(await cancelOrderFromAdmin("")).toEqual({
      ok: false,
      formError: "订单不存在。",
    });
    expect(await cancelOrderFromAdmin("   ")).toEqual({
      ok: false,
      formError: "订单不存在。",
    });
    expect(await cancelOrderFromAdmin(`${RUN_ID}-missing`)).toEqual({
      ok: false,
      formError: "订单不存在。",
    });
    expect(await stockOf(productA)).toBe(stockBefore);
  });
});
