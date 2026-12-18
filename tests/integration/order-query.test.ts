import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { getOrderForUser, getOrdersForUser } from "@/lib/order-queries";

/**
 * 订单查询与归属隔离（M3-05），只允许守卫测试分支。
 */
const RUN_ID = `order-query-${Date.now()}`;
const userIds: string[] = [];
const productIds: string[] = [];

async function createUser(label: string) {
  const id = `${RUN_ID}-user-${label}`;
  const now = new Date();

  await prisma.user.create({
    data: {
      id,
      name: `订单查询测试-${label}`,
      email: `${id}@example.com`,
      emailVerified: false,
      role: "USER",
      createdAt: now,
      updatedAt: now,
    },
  });
  userIds.push(id);
  return { id };
}

async function createProduct(slug: string) {
  const product = await prisma.product.create({
    data: {
      slug: `${RUN_ID}-${slug}`,
      name: `查询测试咖啡 ${slug}`,
      origin: "云南",
      process: "WASHED",
      roast: "LIGHT",
      flavorTags: ["测试风味"],
      weightGrams: 200,
      priceCents: 5800,
      stock: 5,
      description: "订单查询集成测试临时商品",
      imageUrl: "/images/products/yunnan-baoshan-honey.webp",
      isActive: true,
      isFeatured: false,
    },
  });
  productIds.push(product.id);
  return product;
}

async function createOrder(input: {
  userId: string;
  productId: string;
  orderNo: string;
  createdAt: Date;
  productName: string;
  unitPriceCents: number;
  quantity: number;
}) {
  const lineTotalCents = input.unitPriceCents * input.quantity;
  return prisma.order.create({
    data: {
      orderNo: input.orderNo,
      userId: input.userId,
      status: "PENDING_SHIPMENT",
      recipientName: "张三",
      recipientPhone: "13800138000",
      address: "云南省保山市隆阳区某路 1 号",
      subtotalCents: lineTotalCents,
      shippingCents: 0,
      taxCents: 0,
      totalCents: lineTotalCents,
      paymentMethod: "MOCK",
      idempotencyKey: randomUUID(),
      createdAt: input.createdAt,
      items: {
        create: [
          {
            productId: input.productId,
            productName: input.productName,
            productSpec: "200g",
            unitPriceCents: input.unitPriceCents,
            imageUrl: "/images/products/yunnan-baoshan-honey.webp",
            quantity: input.quantity,
            lineTotalCents,
          },
        ],
      },
    },
    include: { items: true },
  });
}

afterAll(async () => {
  if (userIds.length > 0) {
    await prisma.order.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  }
  if (productIds.length > 0) {
    await prisma.product.deleteMany({ where: { id: { in: productIds } } });
  }
  await prisma.$disconnect();
});

describe("订单查询与归属隔离（M3-05）", () => {
  it("列表只查询当前用户订单，按创建时间倒序返回", async () => {
    const userA = await createUser("list-a");
    const userB = await createUser("list-b");
    const product = await createProduct("list");

    const older = await createOrder({
      userId: userA.id,
      productId: product.id,
      orderNo: `${RUN_ID}-old`,
      createdAt: new Date("2026-12-17T10:00:00.000Z"),
      productName: "旧订单快照",
      unitPriceCents: 4900,
      quantity: 1,
    });
    const newer = await createOrder({
      userId: userA.id,
      productId: product.id,
      orderNo: `${RUN_ID}-new`,
      createdAt: new Date("2026-12-18T10:00:00.000Z"),
      productName: "新订单快照",
      unitPriceCents: 7800,
      quantity: 2,
    });
    const other = await createOrder({
      userId: userB.id,
      productId: product.id,
      orderNo: `${RUN_ID}-other`,
      createdAt: new Date("2026-12-18T12:00:00.000Z"),
      productName: "他人订单快照",
      unitPriceCents: 5800,
      quantity: 1,
    });

    const listA = await getOrdersForUser(userA.id);
    expect(listA.map((order) => order.id)).toEqual([newer.id, older.id]);
    expect(listA[0]).toMatchObject({
      orderNo: `${RUN_ID}-new`,
      status: "PENDING_SHIPMENT",
      totalCents: 15600,
    });
    expect(listA[0]?.items).toEqual([
      expect.objectContaining({
        productName: "新订单快照",
        quantity: 2,
      }),
    ]);
    expect(listA.some((order) => order.id === other.id)).toBe(false);

    const listB = await getOrdersForUser(userB.id);
    expect(listB.map((order) => order.id)).toEqual([other.id]);
  });

  it("详情按 userId + orderId 校验归属，且快照不受商品后续修改影响", async () => {
    const userA = await createUser("detail-a");
    const userB = await createUser("detail-b");
    const product = await createProduct("detail");

    const order = await createOrder({
      userId: userA.id,
      productId: product.id,
      orderNo: `${RUN_ID}-detail`,
      createdAt: new Date("2026-12-18T08:00:00.000Z"),
      productName: "历史快照名称",
      unitPriceCents: 8800,
      quantity: 2,
    });

    // 商品后续被改名、改价、下架，历史订单仍返回下单时快照。
    await prisma.product.update({
      where: { id: product.id },
      data: { name: "修改后的商品名", priceCents: 99900, isActive: false },
    });

    const found = await getOrderForUser(userA.id, order.id);
    expect(found).not.toBeNull();
    expect(found).toMatchObject({
      id: order.id,
      orderNo: `${RUN_ID}-detail`,
      status: "PENDING_SHIPMENT",
      recipientName: "张三",
      recipientPhone: "13800138000",
      address: "云南省保山市隆阳区某路 1 号",
      subtotalCents: 17600,
      shippingCents: 0,
      taxCents: 0,
      totalCents: 17600,
      paymentMethod: "MOCK",
    });
    expect(found?.items).toHaveLength(1);
    expect(found?.items[0]).toMatchObject({
      productName: "历史快照名称",
      productSpec: "200g",
      unitPriceCents: 8800,
      quantity: 2,
      lineTotalCents: 17600,
    });
    // 不返回幂等键等内部字段。
    expect(found).not.toHaveProperty("idempotencyKey");

    // 他人访问与不存在/空 id 统一返回 null（页面渲染 404）。
    expect(await getOrderForUser(userB.id, order.id)).toBeNull();
    expect(await getOrderForUser(userA.id, "missing-order-id")).toBeNull();
    expect(await getOrderForUser(userA.id, "")).toBeNull();
  });
});
