import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseAdminUserFilters } from "@/lib/admin-users";
import { prisma } from "@/lib/db";
import { getAdminUsersPage } from "@/lib/user-queries";

const RUN_ID = `admin-user-test-${Date.now()}`;
const userIds: string[] = [];
const orderIds: string[] = [];
const productIds: string[] = [];
let orderCounter = 0;

let userWithOrders: { id: string; name: string; email: string };
let userWithCancelledOnly: { id: string; name: string; email: string };
let userWithoutOrders: { id: string; name: string; email: string };
let productId: string;

async function createUser(
  label: string,
  name: string,
  createdAt: Date,
  password = "hashed-password-should-never-be-selected",
) {
  const id = `${RUN_ID}-user-${label}`;
  const email = `${id}@example.com`;
  await prisma.user.create({
    data: {
      id,
      name,
      email,
      emailVerified: false,
      role: "USER",
      createdAt,
      updatedAt: createdAt,
      accounts: {
        create: {
          id: `${id}-account`,
          accountId: `${id}-account`,
          providerId: "credential",
          password,
          createdAt,
          updatedAt: createdAt,
        },
      },
    },
  });
  userIds.push(id);
  return { id, name, email };
}

async function createOrder(input: {
  label: string;
  userId: string;
  status: "PENDING_SHIPMENT" | "SHIPPED" | "COMPLETED" | "CANCELLED";
  totalCents: number;
  createdAt?: Date;
}) {
  const id = `${RUN_ID}-order-${input.label}`;
  orderIds.push(id);
  orderCounter += 1;
  const orderNo = `MM20991520${String(orderCounter).padStart(4, "0")}`;
  await prisma.order.create({
    data: {
      id,
      orderNo,
      userId: input.userId,
      status: input.status,
      recipientName: "用户列表测试收货人",
      recipientPhone: "13800138000",
      address: "云南省保山市隆阳区用户测试路 1 号",
      subtotalCents: input.totalCents,
      shippingCents: 0,
      taxCents: 0,
      totalCents: input.totalCents,
      paymentMethod: "MOCK",
      idempotencyKey: randomUUID(),
      createdAt: input.createdAt ?? new Date(),
      updatedAt: new Date(),
      items: {
        create: {
          productId,
          productName: "用户列表测试快照",
          productSpec: "200g",
          unitPriceCents: input.totalCents,
          imageUrl: "/images/products/yunnan-baoshan-honey.webp",
          quantity: 1,
          lineTotalCents: input.totalCents,
        },
      },
    },
  });
}

beforeAll(async () => {
  const product = await prisma.product.create({
    data: {
      slug: `${RUN_ID}-coffee`.toLowerCase(),
      name: "用户列表测试咖啡",
      origin: "云南",
      process: "WASHED",
      roast: "LIGHT",
      flavorTags: ["测试"],
      weightGrams: 200,
      priceCents: 5800,
      stock: 10,
      description: "用户列表集成测试临时商品",
      imageUrl: "/images/products/yunnan-baoshan-honey.webp",
      isActive: true,
      isFeatured: false,
    },
  });
  productId = product.id;
  productIds.push(product.id);

  userWithOrders = await createUser(
    "with-orders",
    `${RUN_ID}-消费测试用户`,
    new Date("2026-12-01T04:00:00.000Z"),
  );
  userWithCancelledOnly = await createUser(
    "cancelled-only",
    `${RUN_ID}-仅取消测试用户`,
    new Date("2026-12-02T04:00:00.000Z"),
  );
  userWithoutOrders = await createUser(
    "no-orders",
    `${RUN_ID}-无订单测试用户`,
    new Date("2026-12-03T04:00:00.000Z"),
  );

  await createOrder({
    label: "pending",
    userId: userWithOrders.id,
    status: "PENDING_SHIPMENT",
    totalCents: 5800,
    createdAt: new Date("2026-12-05T01:00:00.000Z"),
  });
  await createOrder({
    label: "shipped",
    userId: userWithOrders.id,
    status: "SHIPPED",
    totalCents: 6800,
    createdAt: new Date("2026-12-05T02:00:00.000Z"),
  });
  await createOrder({
    label: "completed",
    userId: userWithOrders.id,
    status: "COMPLETED",
    totalCents: 8800,
    createdAt: new Date("2026-12-05T03:00:00.000Z"),
  });
  await createOrder({
    label: "cancelled",
    userId: userWithOrders.id,
    status: "CANCELLED",
    totalCents: 9900,
    createdAt: new Date("2026-12-05T04:00:00.000Z"),
  });
  await createOrder({
    label: "cancelled-only",
    userId: userWithCancelledOnly.id,
    status: "CANCELLED",
    totalCents: 7800,
    createdAt: new Date("2026-12-05T05:00:00.000Z"),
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
    await prisma.account.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.session.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  }
  await prisma.$disconnect();
});

describe("后台只读用户列表查询（M5-08）", () => {
  it("返回昵称/邮箱/注册时间/订单数/累计消费，累计消费不含已取消", async () => {
    const result = await getAdminUsersPage(
      parseAdminUserFilters({ q: RUN_ID }),
    );
    expect(result.pagination.total).toBe(3);
    expect(result.users.map((user) => user.email)).toEqual([
      userWithoutOrders.email,
      userWithCancelledOnly.email,
      userWithOrders.email,
    ]);

    const withOrders = result.users.find(
      (user) => user.id === userWithOrders.id,
    );
    expect(withOrders).toEqual({
      id: userWithOrders.id,
      name: `${RUN_ID}-消费测试用户`,
      email: userWithOrders.email,
      createdAt: new Date("2026-12-01T04:00:00.000Z"),
      orderCount: 4,
      totalSpentCents: 5800 + 6800 + 8800,
    });

    const cancelledOnly = result.users.find(
      (user) => user.id === userWithCancelledOnly.id,
    );
    expect(cancelledOnly).toMatchObject({
      orderCount: 1,
      totalSpentCents: 0,
    });

    const noOrders = result.users.find(
      (user) => user.id === userWithoutOrders.id,
    );
    expect(noOrders).toMatchObject({
      orderCount: 0,
      totalSpentCents: 0,
    });
  });

  it("只 select 展示字段，不查询密码/会话等敏感字段", async () => {
    const result = await getAdminUsersPage(
      parseAdminUserFilters({ q: userWithOrders.email }),
    );
    expect(result.users).toHaveLength(1);
    const user = result.users[0];
    expect(Object.keys(user).sort()).toEqual([
      "createdAt",
      "email",
      "id",
      "name",
      "orderCount",
      "totalSpentCents",
    ]);
    expect(user).not.toHaveProperty("password");
    expect(user).not.toHaveProperty("accounts");
    expect(user).not.toHaveProperty("sessions");
    expect(JSON.stringify(user)).not.toContain(
      "hashed-password-should-never-be-selected",
    );
  });

  it("支持按昵称/邮箱大小写不敏感搜索", async () => {
    const byName = await getAdminUsersPage(
      parseAdminUserFilters({ q: "消费测试用户" }),
    );
    expect(byName.pagination.total).toBe(1);
    expect(byName.users[0].id).toBe(userWithOrders.id);

    const byEmailUpper = await getAdminUsersPage(
      parseAdminUserFilters({ q: userWithOrders.email.toUpperCase() }),
    );
    expect(byEmailUpper.pagination.total).toBe(1);
    expect(byEmailUpper.users[0].id).toBe(userWithOrders.id);

    const noMatch = await getAdminUsersPage(
      parseAdminUserFilters({ q: `${RUN_ID}-missing` }),
    );
    expect(noMatch.pagination.total).toBe(0);
    expect(noMatch.users).toEqual([]);
  });
});
