import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { advanceOrderStatusFromAdmin } from "@/lib/order-operations";

const RUN_ID = `admin-order-status-test-${Date.now()}`;
const userIds: string[] = [];
const orderIds: string[] = [];
const productIds: string[] = [];

let userId: string;
let productId: string;
let orderCounter = 0;

async function createOrder(
  label: string,
  status: "PENDING_SHIPMENT" | "SHIPPED" | "COMPLETED" | "CANCELLED",
  withItem = false,
) {
  const id = `${RUN_ID}-order-${label}`;
  orderIds.push(id);
  orderCounter += 1;
  const orderNo = `MM20991319${String(orderCounter).padStart(4, "0")}`;
  await prisma.order.create({
    data: {
      id,
      orderNo,
      userId,
      status,
      recipientName: `状态流转测试-${label}`,
      recipientPhone: "13800138000",
      address: "云南省保山市隆阳区状态测试路 1 号",
      subtotalCents: 11600,
      shippingCents: 0,
      taxCents: 0,
      totalCents: 11600,
      paymentMethod: "MOCK",
      idempotencyKey: randomUUID(),
      ...(withItem
        ? {
            items: {
              create: {
                productId,
                productName: "状态流转快照咖啡",
                productSpec: "200g",
                unitPriceCents: 5800,
                imageUrl: "/images/products/yunnan-baoshan-honey.webp",
                quantity: 2,
                lineTotalCents: 11600,
              },
            },
          }
        : {}),
    },
  });
  return id;
}

beforeAll(async () => {
  userId = `${RUN_ID}-user`;
  userIds.push(userId);
  await prisma.user.create({
    data: {
      id: userId,
      name: "订单状态测试用户",
      email: `${userId}@example.com`,
      emailVerified: false,
      role: "USER",
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  });

  const product = await prisma.product.create({
    data: {
      slug: `${RUN_ID}-coffee`.toLowerCase(),
      name: "订单状态测试咖啡",
      origin: "云南",
      process: "WASHED",
      roast: "LIGHT",
      flavorTags: ["测试"],
      weightGrams: 200,
      priceCents: 5800,
      stock: 10,
      description: "订单状态流转集成测试临时商品",
      imageUrl: "/images/products/yunnan-baoshan-honey.webp",
      isActive: true,
      isFeatured: false,
    },
  });
  productId = product.id;
  productIds.push(product.id);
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

describe("后台订单状态流转（M5-06）", () => {
  it("允许 待发货 → 已发货 → 已完成，且不改订单快照与金额", async () => {
    const orderId = await createOrder("valid", "PENDING_SHIPMENT", true);

    const shipped = await advanceOrderStatusFromAdmin(orderId, "SHIPPED");
    expect(shipped).toEqual({
      ok: true,
      order: {
        id: orderId,
        previousStatus: "PENDING_SHIPMENT",
        status: "SHIPPED",
      },
    });
    expect(
      (await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status,
    ).toBe("SHIPPED");

    const completed = await advanceOrderStatusFromAdmin(orderId, "COMPLETED");
    expect(completed).toEqual({
      ok: true,
      order: {
        id: orderId,
        previousStatus: "SHIPPED",
        status: "COMPLETED",
      },
    });

    const saved = await prisma.order.findUniqueOrThrow({
      where: { id: orderId },
      include: { items: true },
    });
    expect(saved.status).toBe("COMPLETED");
    expect(saved.totalCents).toBe(11600);
    expect(saved.recipientName).toBe("状态流转测试-valid");
    expect(saved.items).toHaveLength(1);
    expect(saved.items[0]).toMatchObject({
      productName: "状态流转快照咖啡",
      unitPriceCents: 5800,
      quantity: 2,
      lineTotalCents: 11600,
    });
  });

  it("拒绝跳级、回退、终态/已取消出发与未知目标状态，且不写库", async () => {
    const pendingId = await createOrder("pending", "PENDING_SHIPMENT");
    const shippedId = await createOrder("shipped", "SHIPPED");
    const completedId = await createOrder("completed", "COMPLETED");
    const cancelledId = await createOrder("cancelled", "CANCELLED");

    const cases: Array<{
      orderId: string;
      nextStatus: string;
      expectedError: string;
      expectedStatus: string;
    }> = [
      {
        orderId: pendingId,
        nextStatus: "COMPLETED",
        expectedError: "当前状态为“待发货”，不能变更为“已完成”。",
        expectedStatus: "PENDING_SHIPMENT",
      },
      {
        orderId: shippedId,
        nextStatus: "SHIPPED",
        expectedError: "当前状态为“已发货”，不能变更为“已发货”。",
        expectedStatus: "SHIPPED",
      },
      {
        orderId: shippedId,
        nextStatus: "PENDING_SHIPMENT",
        expectedError: "不支持的订单状态操作。",
        expectedStatus: "SHIPPED",
      },
      {
        orderId: completedId,
        nextStatus: "SHIPPED",
        expectedError: "当前状态为“已完成”，不能变更为“已发货”。",
        expectedStatus: "COMPLETED",
      },
      {
        orderId: cancelledId,
        nextStatus: "SHIPPED",
        expectedError: "当前状态为“已取消”，不能变更为“已发货”。",
        expectedStatus: "CANCELLED",
      },
      {
        orderId: pendingId,
        nextStatus: "CANCELLED",
        expectedError: "不支持的订单状态操作。",
        expectedStatus: "PENDING_SHIPMENT",
      },
      {
        orderId: pendingId,
        nextStatus: "HACK",
        expectedError: "不支持的订单状态操作。",
        expectedStatus: "PENDING_SHIPMENT",
      },
      {
        orderId: pendingId,
        nextStatus: "",
        expectedError: "不支持的订单状态操作。",
        expectedStatus: "PENDING_SHIPMENT",
      },
    ];

    for (const testCase of cases) {
      expect(
        await advanceOrderStatusFromAdmin(
          testCase.orderId,
          testCase.nextStatus,
        ),
        `${testCase.expectedStatus} + ${testCase.nextStatus}`,
      ).toEqual({ ok: false, formError: testCase.expectedError });
    }

    expect(
      (await prisma.order.findUniqueOrThrow({ where: { id: pendingId } }))
        .status,
    ).toBe("PENDING_SHIPMENT");
    expect(
      (await prisma.order.findUniqueOrThrow({ where: { id: shippedId } }))
        .status,
    ).toBe("SHIPPED");
    expect(
      (await prisma.order.findUniqueOrThrow({ where: { id: completedId } }))
        .status,
    ).toBe("COMPLETED");
    expect(
      (await prisma.order.findUniqueOrThrow({ where: { id: cancelledId } }))
        .status,
    ).toBe("CANCELLED");

    expect(await advanceOrderStatusFromAdmin("", "SHIPPED")).toEqual({
      ok: false,
      formError: "订单不存在。",
    });
    expect(await advanceOrderStatusFromAdmin("   ", "SHIPPED")).toEqual({
      ok: false,
      formError: "订单不存在。",
    });
    expect(
      await advanceOrderStatusFromAdmin(`${RUN_ID}-missing`, "SHIPPED"),
    ).toEqual({ ok: false, formError: "订单不存在。" });
  });

  it("并发推进同一订单只有一个成功，之后不能重复推进", async () => {
    const orderId = await createOrder("race", "PENDING_SHIPMENT");

    const results = await Promise.all([
      advanceOrderStatusFromAdmin(orderId, "SHIPPED"),
      advanceOrderStatusFromAdmin(orderId, "SHIPPED"),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok)).toHaveLength(1);
    expect(
      (await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status,
    ).toBe("SHIPPED");

    const completeResults = await Promise.all([
      advanceOrderStatusFromAdmin(orderId, "COMPLETED"),
      advanceOrderStatusFromAdmin(orderId, "COMPLETED"),
    ]);
    expect(completeResults.filter((result) => result.ok)).toHaveLength(1);
    expect(
      (await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status,
    ).toBe("COMPLETED");

    const again = await advanceOrderStatusFromAdmin(orderId, "COMPLETED");
    expect(again).toEqual({
      ok: false,
      formError: "当前状态为“已完成”，不能变更为“已完成”。",
    });
  });
});
