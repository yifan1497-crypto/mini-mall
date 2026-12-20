import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseAdminOrderFilters } from "@/lib/admin-orders";
import { prisma } from "@/lib/db";
import { getAdminOrderDetail, getAdminOrdersPage } from "@/lib/order-queries";

const RUN_ID = `admin-order-test-${Date.now()}`;
const userIds: string[] = [];
const orderIds: string[] = [];
const productIds: string[] = [];

let userA: { id: string; email: string };
let userB: { id: string; email: string };
let productId: string;
const ordersByLabel: Record<string, { id: string; orderNo: string }> = {};

async function createUser(label: string) {
  const id = `${RUN_ID}-user-${label}`;
  const email = `${id}@example.com`;
  const now = new Date();
  await prisma.user.create({
    data: {
      id,
      name: `后台订单测试-${label}`,
      email,
      emailVerified: false,
      role: "USER",
      createdAt: now,
      updatedAt: now,
    },
  });
  userIds.push(id);
  return { id, email };
}

async function createOrder(input: {
  label: string;
  userId: string;
  status: "PENDING_SHIPMENT" | "SHIPPED" | "COMPLETED" | "CANCELLED";
  createdAt: string;
  totalCents?: number;
  withItem?: boolean;
}) {
  const id = `${RUN_ID}-order-${input.label}`;
  orderIds.push(id);
  const now = new Date();
  const orderNo = `MM209912${String(
    1000 + Math.floor(Math.random() * 8999),
  )}${input.label.slice(0, 6)}`;
  await prisma.order.create({
    data: {
      id,
      orderNo,
      userId: input.userId,
      status: input.status,
      recipientName: `收货人-${input.label}`,
      recipientPhone: "13800138000",
      address: "云南省保山市隆阳区测试路 1 号",
      subtotalCents: input.totalCents ?? 5800,
      shippingCents: 0,
      taxCents: 0,
      totalCents: input.totalCents ?? 5800,
      paymentMethod: "MOCK",
      idempotencyKey: randomUUID(),
      createdAt: new Date(input.createdAt),
      updatedAt: now,
      ...(input.withItem
        ? {
            items: {
              create: {
                productId,
                productName: "后台订单快照咖啡",
                productSpec: "200g",
                unitPriceCents: input.totalCents ?? 5800,
                imageUrl: "/images/products/yunnan-baoshan-honey.webp",
                quantity: 1,
                lineTotalCents: input.totalCents ?? 5800,
              },
            },
          }
        : {}),
    },
  });
  const created = { id, orderNo };
  ordersByLabel[input.label] = created;
  return created;
}

beforeAll(async () => {
  userA = await createUser("a");
  userB = await createUser("b");

  const product = await prisma.product.create({
    data: {
      slug: `${RUN_ID}-coffee`.toLowerCase(),
      name: "后台订单测试咖啡",
      origin: "云南",
      process: "WASHED",
      roast: "LIGHT",
      flavorTags: ["测试"],
      weightGrams: 200,
      priceCents: 5800,
      stock: 10,
      description: "后台订单集成测试临时商品",
      imageUrl: "/images/products/yunnan-baoshan-honey.webp",
      isActive: true,
      isFeatured: false,
    },
  });
  productId = product.id;
  productIds.push(product.id);

  // 上海时区自然日边界：
  // 2026-12-19 23:59:59 / 2026-12-20 00:00:00 / 2026-12-20 23:59:59 / 2026-12-21 00:00:00
  await createOrder({
    label: "a-19",
    userId: userA.id,
    status: "PENDING_SHIPMENT",
    createdAt: "2026-12-19T15:59:59.000Z",
    totalCents: 5800,
  });
  await createOrder({
    label: "a-20",
    userId: userA.id,
    status: "SHIPPED",
    createdAt: "2026-12-19T16:00:00.000Z",
    totalCents: 6800,
  });
  await createOrder({
    label: "b-20",
    userId: userB.id,
    status: "COMPLETED",
    createdAt: "2026-12-20T15:59:59.000Z",
    totalCents: 8800,
    withItem: true,
  });
  await createOrder({
    label: "b-21",
    userId: userB.id,
    status: "CANCELLED",
    createdAt: "2026-12-20T16:00:00.000Z",
    totalCents: 7800,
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

describe("后台订单查询（M5-05）", () => {
  it("按顾客邮箱搜索并按创建时间倒序返回，只选必要字段", async () => {
    const result = await getAdminOrdersPage(
      parseAdminOrderFilters({ q: userA.email }),
    );
    expect(result.pagination.total).toBe(2);
    expect(result.orders).toHaveLength(2);
    expect(result.orders.map((order) => order.totalCents)).toEqual([
      6800, 5800,
    ]);
    expect(result.orders.every((order) => order.user.email === userA.email)).toBe(
      true,
    );
    expect(Object.keys(result.orders[0]).sort()).toEqual([
      "createdAt",
      "id",
      "orderNo",
      "status",
      "totalCents",
      "user",
    ]);
    expect(Object.keys(result.orders[0].user)).toEqual(["email"]);
  });

  it("支持订单号模糊搜索、状态筛选与组合条件", async () => {
    const byOrderNo = await getAdminOrdersPage(
      parseAdminOrderFilters({
        q: ordersByLabel["b-20"].orderNo.slice(2, -4),
      }),
    );
    expect(byOrderNo.orders.some((order) => order.id === ordersByLabel["b-20"].id)).toBe(
      true,
    );
    expect(
      byOrderNo.orders.every((order) =>
        order.orderNo.includes(ordersByLabel["b-20"].orderNo.slice(2, -4)),
      ),
    ).toBe(true);

    const shipped = await getAdminOrdersPage(
      parseAdminOrderFilters({
        q: userA.email,
        status: "SHIPPED",
      }),
    );
    expect(shipped.pagination.total).toBe(1);
    expect(shipped.orders[0]).toMatchObject({
      status: "SHIPPED",
      totalCents: 6800,
    });

    const cancelled = await getAdminOrdersPage(
      parseAdminOrderFilters({
        q: userB.email,
        status: "CANCELLED",
      }),
    );
    expect(cancelled.pagination.total).toBe(1);
    expect(cancelled.orders[0].status).toBe("CANCELLED");
  });

  it("按上海自然日闭区间筛选下单时间（含跨日边界）", async () => {
    const day = await getAdminOrdersPage(
      parseAdminOrderFilters({
        q: "admin-order-test-",
        from: "2026-12-20",
        to: "2026-12-20",
      }),
    );
    // 仅 2026-12-20 上海时间的两笔：a-20、b-20。
    expect(day.pagination.total).toBe(2);
    expect(day.orders.map((order) => order.status)).toEqual([
      "COMPLETED",
      "SHIPPED",
    ]);
    const emailsOnDay = day.orders.map((order) => order.user.email);
    expect(emailsOnDay).toEqual([userB.email, userA.email]);

    const fromSecondDay = await getAdminOrdersPage(
      parseAdminOrderFilters({
        q: userB.email,
        from: "2026-12-21",
        to: "2026-12-21",
      }),
    );
    expect(fromSecondDay.pagination.total).toBe(1);
    expect(fromSecondDay.orders[0].status).toBe("CANCELLED");
  });

  it("订单详情返回快照、收货信息与顾客邮箱，不泄露密码/幂等键", async () => {
    const list = await getAdminOrdersPage(
      parseAdminOrderFilters({ q: userB.email, status: "COMPLETED" }),
    );
    expect(list.orders).toHaveLength(1);
    const detail = await getAdminOrderDetail(list.orders[0].id);
    expect(detail).not.toBeNull();
    if (!detail) return;

    expect(detail).toMatchObject({
      orderNo: list.orders[0].orderNo,
      status: "COMPLETED",
      recipientName: "收货人-b-20",
      recipientPhone: "13800138000",
      totalCents: 8800,
      user: { email: userB.email },
    });
    expect(detail.items).toHaveLength(1);
    expect(detail.items[0]).toMatchObject({
      productName: "后台订单快照咖啡",
      productSpec: "200g",
      unitPriceCents: 8800,
      quantity: 1,
      lineTotalCents: 8800,
    });
    expect(detail).not.toHaveProperty("idempotencyKey");
    expect(Object.keys(detail.user).sort()).toEqual(["email", "name"]);
    expect(detail.user).not.toHaveProperty("password");

    expect(await getAdminOrderDetail(`${RUN_ID}-missing`)).toBeNull();
    expect(await getAdminOrderDetail("")).toBeNull();
  });
});
