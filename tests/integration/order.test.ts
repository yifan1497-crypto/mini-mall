import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { createOrderFromCart } from "@/lib/order-operations";
import { getOrderDateKey } from "@/lib/orders";

/**
 * 订单创建事务与库存扣减（M3-03），只允许守卫测试分支。
 */
const RUN_ID = `order-test-${Date.now()}`;
const NOW = new Date("2026-12-18T02:00:00.000Z");
const DATE_KEY = getOrderDateKey(NOW);
const userIds: string[] = [];
const productIds: string[] = [];
let initialCounterSequence: number | null = null;

beforeAll(async () => {
  const counter = await prisma.dailyOrderCounter.findUnique({
    where: { date: DATE_KEY },
  });
  initialCounterSequence = counter?.lastSequence ?? null;
});

function newKey(): string {
  return randomUUID();
}

function getSequence(orderNo: string): number {
  return Number(orderNo.slice(2 + DATE_KEY.length));
}

async function createUser(label: string) {
  const id = `${RUN_ID}-user-${label}`;
  const now = new Date();

  await prisma.user.create({
    data: {
      id,
      name: `订单测试-${label}`,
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

async function createProduct(input: {
  slug: string;
  stock: number;
  priceCents?: number;
  isActive?: boolean;
}) {
  const product = await prisma.product.create({
    data: {
      slug: `${RUN_ID}-${input.slug}`,
      name: `订单测试咖啡 ${input.slug}`,
      origin: "云南",
      process: "WASHED",
      roast: "LIGHT",
      flavorTags: ["测试风味"],
      weightGrams: 200,
      priceCents: input.priceCents ?? 5800,
      stock: input.stock,
      description: "订单集成测试临时商品",
      imageUrl: "/images/products/yunnan-baoshan-honey.webp",
      isActive: input.isActive ?? true,
      isFeatured: false,
    },
  });
  productIds.push(product.id);
  return product;
}

async function addCart(userId: string, productId: string, quantity: number) {
  await prisma.cartItem.create({ data: { userId, productId, quantity } });
}

function orderInput(
  userId: string,
  idempotencyKey = newKey(),
  overrides: Partial<{
    recipientName: string;
    recipientPhone: string;
    address: string;
  }> = {},
) {
  return {
    userId,
    recipientName: overrides.recipientName ?? "张三",
    recipientPhone: overrides.recipientPhone ?? "13800138000",
    address: overrides.address ?? "云南省保山市隆阳区某路 1 号",
    idempotencyKey,
    now: NOW,
  };
}

afterAll(async () => {
  if (userIds.length > 0) {
    await prisma.order.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.cartItem.deleteMany({
      where: { userId: { in: userIds } },
    });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  }
  if (productIds.length > 0) {
    await prisma.product.deleteMany({ where: { id: { in: productIds } } });
  }
  if (initialCounterSequence === null) {
    await prisma.dailyOrderCounter.deleteMany({ where: { date: DATE_KEY } });
  } else {
    await prisma.dailyOrderCounter.upsert({
      where: { date: DATE_KEY },
      create: { date: DATE_KEY, lastSequence: initialCounterSequence },
      update: { lastSequence: initialCounterSequence },
    });
  }
  await prisma.$disconnect();
});

describe("订单创建事务（M3-03）", () => {
  it("成功创建订单：订单号递增、快照完整、条件扣库存、清空购物车", async () => {
    const user = await createUser("success");
    const productA = await createProduct({
      slug: "success-a",
      stock: 5,
      priceCents: 5800,
    });
    const productB = await createProduct({
      slug: "success-b",
      stock: 3,
      priceCents: 7800,
    });

    await addCart(user.id, productA.id, 2);
    await addCart(user.id, productB.id, 1);

    const first = await createOrderFromCart(orderInput(user.id, newKey()));
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.idempotent).toBe(false);
    expect(first.order.orderNo).toMatch(new RegExp(`^MM${DATE_KEY}\\d{4,}$`));

    const saved = await prisma.order.findUniqueOrThrow({
      where: { id: first.order.id },
      include: { items: true },
    });

    expect(saved.orderNo).toBe(first.order.orderNo);
    expect(saved.status).toBe("PENDING_SHIPMENT");
    expect(saved.recipientName).toBe("张三");
    expect(saved.recipientPhone).toBe("13800138000");
    expect(saved.address).toBe("云南省保山市隆阳区某路 1 号");
    expect(saved.subtotalCents).toBe(2 * 5800 + 7800);
    expect(saved.shippingCents).toBe(0);
    expect(saved.taxCents).toBe(0);
    expect(saved.totalCents).toBe(19400);
    expect(saved.paymentMethod).toBe("MOCK");
    expect(saved.items).toHaveLength(2);

    const itemA = saved.items.find((item) => item.productId === productA.id);
    expect(itemA).toMatchObject({
      productName: productA.name,
      productSpec: "200g",
      unitPriceCents: 5800,
      imageUrl: productA.imageUrl,
      quantity: 2,
      lineTotalCents: 11600,
    });

    const itemB = saved.items.find((item) => item.productId === productB.id);
    expect(itemB).toMatchObject({
      productName: productB.name,
      productSpec: "200g",
      unitPriceCents: 7800,
      quantity: 1,
      lineTotalCents: 7800,
    });

    const [afterA, afterB] = await Promise.all([
      prisma.product.findUniqueOrThrow({ where: { id: productA.id } }),
      prisma.product.findUniqueOrThrow({ where: { id: productB.id } }),
    ]);
    expect(afterA.stock).toBe(3);
    expect(afterB.stock).toBe(2);
    expect(
      await prisma.cartItem.count({ where: { userId: user.id } }),
    ).toBe(0);

    // 第二笔订单：日期相同、序号顺延 1。
    await addCart(user.id, productA.id, 1);
    const second = await createOrderFromCart(orderInput(user.id, newKey()));
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.order.orderNo).toMatch(new RegExp(`^MM${DATE_KEY}\\d{4,}$`));
    expect(getSequence(second.order.orderNo)).toBe(
      getSequence(first.order.orderNo) + 1,
    );
    expect(
      (await prisma.product.findUniqueOrThrow({ where: { id: productA.id } }))
        .stock,
    ).toBe(2);
  });

  it("拒绝空购物车、非法幂等键与非法收货信息，且不产生订单", async () => {
    const user = await createUser("invalid");

    expect(await createOrderFromCart(orderInput(user.id, newKey()))).toEqual({
      ok: false,
      reason: "EMPTY_CART",
    });

    expect(await createOrderFromCart(orderInput(user.id, "not-a-uuid"))).toEqual(
      { ok: false, reason: "INVALID_INPUT" },
    );

    expect(
      await createOrderFromCart(
        orderInput(user.id, newKey(), { recipientPhone: "12345" }),
      ),
    ).toEqual({ ok: false, reason: "INVALID_INPUT" });

    expect(await prisma.order.count({ where: { userId: user.id } })).toBe(0);
  });

  it("先扣减的商品之后失败时整笔回滚：不产生部分扣减与部分订单", async () => {
    const user = await createUser("rollback");
    const p1 = await createProduct({ slug: "rollback-1", stock: 5, priceCents: 4000 });
    const p2 = await createProduct({ slug: "rollback-2", stock: 5, priceCents: 6000 });
    // 确认扣减顺序按 productId 升序，让库存足够的商品先被扣减，再让第二个失败。
    const [first, second] =
      p1.id < p2.id ? [p1, p2] : [p2, p1];

    await addCart(user.id, first.id, 1);
    await addCart(user.id, second.id, 6); // 超过库存 5

    const counterBefore = await prisma.dailyOrderCounter.findUnique({
      where: { date: DATE_KEY },
    });

    const result = await createOrderFromCart(orderInput(user.id, newKey()));

    expect(result).toEqual({
      ok: false,
      reason: "ITEM_UNAVAILABLE",
      item: {
        productId: second.id,
        name: second.name,
        reason: "INSUFFICIENT_STOCK",
        availableStock: 5,
      },
    });

    expect(await prisma.order.count({ where: { userId: user.id } })).toBe(0);
    const [stockFirst, stockSecond] = await Promise.all([
      prisma.product.findUniqueOrThrow({ where: { id: first.id } }),
      prisma.product.findUniqueOrThrow({ where: { id: second.id } }),
    ]);
    expect(stockFirst.stock).toBe(5);
    expect(stockSecond.stock).toBe(5);

    const cart = await prisma.cartItem.findMany({
      where: { userId: user.id },
      orderBy: { productId: "asc" },
    });
    expect(cart).toHaveLength(2);
    expect(cart.map((item) => item.quantity)).toEqual(
      first.id < second.id ? [1, 6] : [6, 1],
    );

    const counterAfter = await prisma.dailyOrderCounter.findUnique({
      where: { date: DATE_KEY },
    });
    expect(counterAfter?.lastSequence).toBe(counterBefore?.lastSequence);
  });

  it("拒绝已下架与售罄商品，不改变库存与购物车", async () => {
    const user = await createUser("unavailable");
    const inactive = await createProduct({
      slug: "inactive",
      stock: 10,
      isActive: false,
    });
    await addCart(user.id, inactive.id, 1);

    const inactiveResult = await createOrderFromCart(
      orderInput(user.id, newKey()),
    );
    expect(inactiveResult).toEqual({
      ok: false,
      reason: "ITEM_UNAVAILABLE",
      item: {
        productId: inactive.id,
        name: inactive.name,
        reason: "INACTIVE",
        availableStock: 10,
      },
    });

    await prisma.cartItem.deleteMany({ where: { userId: user.id } });
    const soldOut = await createProduct({ slug: "soldout", stock: 0 });
    await addCart(user.id, soldOut.id, 1);

    const soldOutResult = await createOrderFromCart(
      orderInput(user.id, newKey()),
    );
    expect(soldOutResult).toEqual({
      ok: false,
      reason: "ITEM_UNAVAILABLE",
      item: {
        productId: soldOut.id,
        name: soldOut.name,
        reason: "SOLD_OUT",
        availableStock: 0,
      },
    });

    expect(await prisma.order.count({ where: { userId: user.id } })).toBe(0);
    expect(
      (await prisma.product.findUniqueOrThrow({ where: { id: inactive.id } }))
        .stock,
    ).toBe(10);
    expect(
      await prisma.cartItem.count({ where: { userId: user.id } }),
    ).toBe(1);
  });

  it("两人同时购买最后一件：仅一人成功，库存不为负", async () => {
    const product = await createProduct({ slug: "last-one", stock: 1 });
    const userA = await createUser("last-a");
    const userB = await createUser("last-b");
    await addCart(userA.id, product.id, 1);
    await addCart(userB.id, product.id, 1);

    const results = await Promise.all([
      createOrderFromCart(orderInput(userA.id, newKey())),
      createOrderFromCart(orderInput(userB.id, newKey())),
    ]);

    const successes = results.filter((result) => result.ok);
    const failures = results.filter((result) => !result.ok);
    expect(successes).toHaveLength(1);
    expect(failures).toHaveLength(1);

    const failure = failures[0];
    expect(failure?.ok).toBe(false);
    if (failure && !failure.ok) {
      expect(failure.reason).toBe("ITEM_UNAVAILABLE");
      if (failure.reason === "ITEM_UNAVAILABLE") {
        expect(failure.item.reason).toMatch(/SOLD_OUT|INSUFFICIENT_STOCK/);
        expect(failure.item.availableStock).toBe(0);
      }
    }

    const after = await prisma.product.findUniqueOrThrow({
      where: { id: product.id },
    });
    expect(after.stock).toBe(0);
    const orders = await prisma.order.findMany({
      where: { userId: { in: [userA.id, userB.id] } },
    });
    expect(orders).toHaveLength(1);
    // 失败一方的购物车保持不变。
    const cartCount =
      (await prisma.cartItem.count({ where: { userId: userA.id } })) +
      (await prisma.cartItem.count({ where: { userId: userB.id } }));
    expect(cartCount).toBe(1);
  });

  it("幂等：同一幂等键顺序与并发重复提交只生成一单、只扣一次库存", async () => {
    // 顺序重放（第二次购物车已空）。
    const user = await createUser("idem-seq");
    const product = await createProduct({ slug: "idem-seq", stock: 5 });
    await addCart(user.id, product.id, 2);
    const key = newKey();

    const first = await createOrderFromCart(orderInput(user.id, key));
    const second = await createOrderFromCart(orderInput(user.id, key));

    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (!first.ok || !second.ok) return;
    expect(first.idempotent).toBe(false);
    expect(second.idempotent).toBe(true);
    expect(second.order).toEqual(first.order);
    expect(await prisma.order.count({ where: { userId: user.id } })).toBe(1);
    expect(
      (await prisma.product.findUniqueOrThrow({ where: { id: product.id } }))
        .stock,
    ).toBe(3);

    // 并发重复提交（同一幂等键同时到达）。
    const userConcurrent = await createUser("idem-concurrent");
    const productConcurrent = await createProduct({
      slug: "idem-concurrent",
      stock: 5,
    });
    await addCart(userConcurrent.id, productConcurrent.id, 2);
    const concurrentKey = newKey();

    const concurrentResults = await Promise.all([
      createOrderFromCart(orderInput(userConcurrent.id, concurrentKey)),
      createOrderFromCart(orderInput(userConcurrent.id, concurrentKey)),
    ]);

    expect(concurrentResults.every((result) => result.ok)).toBe(true);
    if (!concurrentResults[0]?.ok || !concurrentResults[1]?.ok) return;
    expect(concurrentResults[0].order).toEqual(concurrentResults[1].order);
    expect(
      await prisma.order.count({ where: { userId: userConcurrent.id } }),
    ).toBe(1);
    expect(
      (
        await prisma.product.findUniqueOrThrow({
          where: { id: productConcurrent.id },
        })
      ).stock,
    ).toBe(3);
  });

  it("幂等键被其他用户复用时拒绝，不泄露订单且不改动库存", async () => {
    const userA = await createUser("idem-owner");
    const userB = await createUser("idem-other");
    const productA = await createProduct({ slug: "idem-owner", stock: 5 });
    const productB = await createProduct({ slug: "idem-other", stock: 5 });
    await addCart(userA.id, productA.id, 1);
    await addCart(userB.id, productB.id, 1);

    const key = newKey();
    const ownerResult = await createOrderFromCart(orderInput(userA.id, key));
    expect(ownerResult.ok).toBe(true);

    const otherResult = await createOrderFromCart(orderInput(userB.id, key));
    expect(otherResult).toEqual({ ok: false, reason: "CONFLICT" });
    expect(await prisma.order.count({ where: { userId: userB.id } })).toBe(0);
    expect(
      (await prisma.product.findUniqueOrThrow({ where: { id: productB.id } }))
        .stock,
    ).toBe(5);
  });

  it("并发下单生成不重复且连续的订单号", async () => {
    const product = await createProduct({ slug: "concurrent-no", stock: 10 });
    const userA = await createUser("no-a");
    const userB = await createUser("no-b");
    await addCart(userA.id, product.id, 1);
    await addCart(userB.id, product.id, 1);

    const results = await Promise.all([
      createOrderFromCart(orderInput(userA.id, newKey())),
      createOrderFromCart(orderInput(userB.id, newKey())),
    ]);

    expect(results.every((result) => result.ok)).toBe(true);
    if (!results[0]?.ok || !results[1]?.ok) return;
    const noA = results[0].order.orderNo;
    const noB = results[1].order.orderNo;
    expect(noA).not.toBe(noB);
    expect(Math.abs(getSequence(noA) - getSequence(noB))).toBe(1);
    expect(
      (await prisma.product.findUniqueOrThrow({ where: { id: product.id } }))
        .stock,
    ).toBe(8);
  });

  it("同一用户用不同幂等键并发结算只生成一单、库存只扣一次", async () => {
    const user = await createUser("same-user-diff-keys");
    const product = await createProduct({ slug: "same-user-diff-keys", stock: 10 });
    await addCart(user.id, product.id, 2);

    const results = await Promise.all([
      createOrderFromCart(orderInput(user.id, newKey())),
      createOrderFromCart(orderInput(user.id, newKey())),
    ]);

    const successes = results.filter((result) => result.ok);
    const failures = results.filter((result) => !result.ok);
    expect(successes).toHaveLength(1);
    expect(failures).toEqual([{ ok: false, reason: "EMPTY_CART" }]);
    expect(await prisma.order.count({ where: { userId: user.id } })).toBe(1);
    expect(
      (await prisma.product.findUniqueOrThrow({ where: { id: product.id } }))
        .stock,
    ).toBe(8);
    expect(
      await prisma.cartItem.count({ where: { userId: user.id } }),
    ).toBe(0);
  });

  it("同幂等键并发且库存刚好等于购买数量时两者都返回同一订单", async () => {
    const user = await createUser("same-key-tight-stock");
    const product = await createProduct({
      slug: "same-key-tight-stock",
      stock: 2,
    });
    await addCart(user.id, product.id, 2);
    const key = newKey();

    const results = await Promise.all([
      createOrderFromCart(orderInput(user.id, key)),
      createOrderFromCart(orderInput(user.id, key)),
    ]);

    expect(results.every((result) => result.ok)).toBe(true);
    if (!results[0]?.ok || !results[1]?.ok) return;
    expect(results[0].order).toEqual(results[1].order);
    expect(await prisma.order.count({ where: { userId: user.id } })).toBe(1);
    expect(
      (await prisma.product.findUniqueOrThrow({ where: { id: product.id } }))
        .stock,
    ).toBe(0);
    expect(
      await prisma.cartItem.count({ where: { userId: user.id } }),
    ).toBe(0);
  });

  it("并发改价时订单快照使用库存扣减时的最新价格", async () => {
    const user = await createUser("price-race");
    const product = await createProduct({
      slug: "price-race",
      stock: 5,
      priceCents: 5000,
    });
    await addCart(user.id, product.id, 2);

    let signalLocked!: () => void;
    let releaseLock!: () => void;
    const locked = new Promise<void>((resolve) => {
      signalLocked = resolve;
    });
    const release = new Promise<void>((resolve) => {
      releaseLock = resolve;
    });

    // 独立事务先锁住商品行并改价，但暂不提交。
    const priceTransaction = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM "Product" WHERE id = ${product.id} FOR UPDATE
      `;
      await tx.product.update({
        where: { id: product.id },
        data: { priceCents: 7500 },
      });
      signalLocked();
      await release;
    });

    await locked;
    // 下单事务读取购物车后会阻塞在商品行更新上，直到上面的事务提交。
    const orderPromise = createOrderFromCart(orderInput(user.id, newKey()));
    await new Promise((resolve) => setTimeout(resolve, 300));
    releaseLock();
    const [orderResult] = await Promise.all([orderPromise, priceTransaction]);

    expect(orderResult.ok).toBe(true);
    if (!orderResult.ok) return;

    const saved = await prisma.order.findUniqueOrThrow({
      where: { id: orderResult.order.id },
      include: { items: true },
    });
    expect(saved.items).toHaveLength(1);
    expect(saved.items[0]).toMatchObject({
      unitPriceCents: 7500,
      quantity: 2,
      lineTotalCents: 15000,
    });
    expect(saved.totalCents).toBe(15000);
    expect(
      (await prisma.product.findUniqueOrThrow({ where: { id: product.id } }))
        .stock,
    ).toBe(3);
  });

  it("订单计数器缺失或被重置时从已有订单最大序号顺延，不重号", async () => {
    const user = await createUser("counter-heal");
    const product = await createProduct({ slug: "counter-heal", stock: 5 });

    await addCart(user.id, product.id, 1);
    const first = await createOrderFromCart(orderInput(user.id, newKey()));
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const firstSeq = getSequence(first.order.orderNo);

    // 计数器行被误删：下一单从当日已有订单的最大序号继续。
    await prisma.dailyOrderCounter.deleteMany({ where: { date: DATE_KEY } });
    await addCart(user.id, product.id, 1);
    const second = await createOrderFromCart(orderInput(user.id, newKey()));
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    const secondSeq = getSequence(second.order.orderNo);
    expect(secondSeq).toBe(firstSeq + 1);

    // 计数器被重置为更小值：仍以已有订单最大序号为准顺延。
    await prisma.dailyOrderCounter.update({
      where: { date: DATE_KEY },
      data: { lastSequence: 1 },
    });
    await addCart(user.id, product.id, 1);
    const third = await createOrderFromCart(orderInput(user.id, newKey()));
    expect(third.ok).toBe(true);
    if (!third.ok) return;
    expect(getSequence(third.order.orderNo)).toBe(secondSeq + 1);
  });
});
