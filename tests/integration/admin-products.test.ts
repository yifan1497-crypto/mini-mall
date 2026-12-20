import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import type { ProductFormData } from "@/lib/admin-product-form";
import {
  createProductFromForm,
  deleteProductFromAdmin,
  setProductActiveFromAdmin,
  updateProductFromForm,
} from "@/lib/admin-product-operations";
import { getCartForUser } from "@/lib/cart-operations";
import { prisma } from "@/lib/db";
import { createOrderFromCart } from "@/lib/order-operations";

const RUN_ID = `admin-product-test-${Date.now()}`;
const productIds: string[] = [];
const userIds: string[] = [];
const orderIds: string[] = [];

function productData(overrides: Partial<ProductFormData> = {}): ProductFormData {
  return {
    name: "后台集成测试咖啡",
    slug: `${RUN_ID}-coffee`.toLowerCase(),
    origin: "云南",
    process: "WASHED",
    roast: "LIGHT",
    flavorTags: ["测试", "坚果"],
    weightGrams: 200,
    priceCents: 5800,
    stock: 10,
    description: "后台商品集成测试简介",
    imageUrl: "/images/products/yunnan-baoshan-honey.webp",
    isActive: true,
    isFeatured: false,
    ...overrides,
  };
}

afterAll(async () => {
  if (orderIds.length > 0) {
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
  }
  if (userIds.length > 0) {
    await prisma.cartItem.deleteMany({ where: { userId: { in: userIds } } });
  }
  if (productIds.length > 0) {
    await prisma.product.deleteMany({ where: { id: { in: productIds } } });
  }
  if (userIds.length > 0) {
    await prisma.session.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.account.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  }
});

describe("后台商品创建与更新（M5-03）", () => {
  it("创建商品并按表单数据入库", async () => {
    const result = await createProductFromForm(
      productData({
        slug: `${RUN_ID}-create`.toLowerCase(),
        priceCents: 6850,
        stock: 3,
        flavorTags: ["红糖", "柑橘"],
        isFeatured: true,
      }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    productIds.push(result.product.id);

    const saved = await prisma.product.findUniqueOrThrow({
      where: { id: result.product.id },
    });
    expect(saved).toMatchObject({
      name: "后台集成测试咖啡",
      slug: `${RUN_ID}-create`.toLowerCase(),
      origin: "云南",
      process: "WASHED",
      roast: "LIGHT",
      flavorTags: ["红糖", "柑橘"],
      priceCents: 6850,
      stock: 3,
      isActive: true,
      isFeatured: true,
    });
  });

  it("重复 slug 返回字段级错误且不覆盖已有商品", async () => {
    const slug = `${RUN_ID}-unique`.toLowerCase();
    const first = await createProductFromForm(productData({ slug }));
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    productIds.push(first.product.id);

    const second = await createProductFromForm(
      productData({ slug, name: "试图覆盖的商品" }),
    );

    expect(second).toEqual({
      ok: false,
      fieldErrors: { slug: "该 slug 已被占用，请更换。" },
      formError: "保存失败，请修正后重试。",
    });

    const original = await prisma.product.findUniqueOrThrow({
      where: { id: first.product.id },
    });
    expect(original.name).toBe("后台集成测试咖啡");
  });

  it("更新商品字段；不存在的商品返回明确错误", async () => {
    const created = await createProductFromForm(
      productData({ slug: `${RUN_ID}-update`.toLowerCase() }),
    );
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    productIds.push(created.product.id);

    const newSlug = `${RUN_ID}-updated`.toLowerCase();
    const updated = await updateProductFromForm(created.product.id, {
      ...productData({
        slug: newSlug,
        name: "更新后的咖啡",
        priceCents: 9900,
        stock: 0,
        isActive: false,
        isFeatured: true,
      }),
    });

    expect(updated.ok).toBe(true);
    if (!updated.ok) return;
    expect(updated.product).toEqual({
      id: created.product.id,
      slug: newSlug,
      previousSlug: `${RUN_ID}-update`.toLowerCase(),
    });

    const saved = await prisma.product.findUniqueOrThrow({
      where: { id: created.product.id },
    });
    expect(saved).toMatchObject({
      name: "更新后的咖啡",
      slug: newSlug,
      priceCents: 9900,
      stock: 0,
      isActive: false,
      isFeatured: true,
    });

    const missing = await updateProductFromForm(
      `${RUN_ID}-missing`,
      productData(),
    );
    expect(missing).toEqual({
      ok: false,
      formError: "商品不存在或已被删除。",
    });
  });

  it("编辑商品不影响历史订单快照与金额", async () => {
    const created = await createProductFromForm(
      productData({
        slug: `${RUN_ID}-snapshot`.toLowerCase(),
        name: "快照原始咖啡",
        priceCents: 8800,
      }),
    );
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    productIds.push(created.product.id);

    const userId = `${RUN_ID}-user`;
    userIds.push(userId);
    const now = new Date();
    await prisma.user.create({
      data: {
        id: userId,
        name: "后台测试用户",
        email: `${userId}@example.com`,
        emailVerified: false,
        role: "USER",
        createdAt: now,
        updatedAt: now,
      },
    });

    const orderId = `${RUN_ID}-order`;
    orderIds.push(orderId);
    await prisma.order.create({
      data: {
        id: orderId,
        orderNo: `MM20991218${String(
          1000 + Math.floor(Math.random() * 8000),
        )}`,
        userId,
        status: "PENDING_SHIPMENT",
        recipientName: "测试收货人",
        recipientPhone: "13800138000",
        address: "云南省保山市隆阳区测试路 1 号",
        subtotalCents: 17600,
        shippingCents: 0,
        taxCents: 0,
        totalCents: 17600,
        paymentMethod: "MOCK",
        idempotencyKey: randomUUID(),
        items: {
          create: {
            productId: created.product.id,
            productName: "快照原始咖啡",
            productSpec: "200g",
            unitPriceCents: 8800,
            imageUrl: "/images/products/yunnan-baoshan-honey.webp",
            quantity: 2,
            lineTotalCents: 17600,
          },
        },
      },
    });

    const updated = await updateProductFromForm(
      created.product.id,
      productData({
        slug: `${RUN_ID}-snapshot`.toLowerCase(),
        name: "改名并改价后的咖啡",
        priceCents: 99900,
        isActive: false,
      }),
    );
    expect(updated.ok).toBe(true);

    const item = await prisma.orderItem.findFirstOrThrow({
      where: { orderId },
    });
    expect(item).toMatchObject({
      productName: "快照原始咖啡",
      unitPriceCents: 8800,
      lineTotalCents: 17600,
    });
    const order = await prisma.order.findUniqueOrThrow({
      where: { id: orderId },
    });
    expect(order.totalCents).toBe(17600);
  });
});

async function createTestUser(label: string): Promise<string> {
  const userId = `${RUN_ID}-m504-${label}`;
  userIds.push(userId);
  const now = new Date();
  await prisma.user.create({
    data: {
      id: userId,
      name: `M5-04 测试用户 ${label}`,
      email: `${userId}@example.com`,
      emailVerified: false,
      role: "USER",
      createdAt: now,
      updatedAt: now,
    },
  });
  return userId;
}

describe("后台商品上下架与删除规则（M5-04）", () => {
  it("上下架切换只更新 isActive；不存在的商品返回明确错误", async () => {
    const created = await createProductFromForm(
      productData({ slug: `${RUN_ID}-m504-toggle`.toLowerCase() }),
    );
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    productIds.push(created.product.id);

    const deactivated = await setProductActiveFromAdmin(
      created.product.id,
      false,
    );
    expect(deactivated).toEqual({
      ok: true,
      product: {
        id: created.product.id,
        slug: `${RUN_ID}-m504-toggle`.toLowerCase(),
        isActive: false,
      },
    });
    const afterOff = await prisma.product.findUniqueOrThrow({
      where: { id: created.product.id },
    });
    expect(afterOff.isActive).toBe(false);

    const activated = await setProductActiveFromAdmin(
      created.product.id,
      true,
    );
    expect(activated).toEqual({
      ok: true,
      product: {
        id: created.product.id,
        slug: `${RUN_ID}-m504-toggle`.toLowerCase(),
        isActive: true,
      },
    });

    const missing = await setProductActiveFromAdmin(
      `${RUN_ID}-m504-missing`,
      false,
    );
    expect(missing).toEqual({
      ok: false,
      formError: "商品不存在或已被删除。",
    });
    expect(
      await setProductActiveFromAdmin("   ", false),
    ).toEqual({
      ok: false,
      formError: "商品不存在或已被删除。",
    });
  });

  it("下架后顾客端查询不可见、购物车标记不可购买、结算失败", async () => {
    const created = await createProductFromForm(
      productData({ slug: `${RUN_ID}-m504-inactive`.toLowerCase() }),
    );
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    productIds.push(created.product.id);
    const userId = await createTestUser("inactive");

    await prisma.cartItem.create({
      data: { userId, productId: created.product.id, quantity: 1 },
    });

    const toggled = await setProductActiveFromAdmin(created.product.id, false);
    expect(toggled.ok).toBe(true);

    // 顾客端列表/详情查询依赖 isActive: true，因此下架后查不到。
    const storefrontProduct = await prisma.product.findFirst({
      where: { slug: created.product.slug, isActive: true },
    });
    expect(storefrontProduct).toBeNull();

    const cart = await getCartForUser(userId);
    expect(cart).toHaveLength(1);
    expect(cart[0].availability).toBe("INACTIVE");

    const checkout = await createOrderFromCart({
      userId,
      recipientName: "张三",
      recipientPhone: "13800138000",
      address: "云南省保山市隆阳区某路 1 号",
      idempotencyKey: randomUUID(),
    });
    expect(checkout).toEqual({
      ok: false,
      reason: "ITEM_UNAVAILABLE",
      item: {
        productId: created.product.id,
        name: "后台集成测试咖啡",
        reason: "INACTIVE",
        availableStock: 10,
      },
    });
    expect(
      await prisma.order.count({ where: { userId } }),
    ).toBe(0);
    // 结算失败不扣库存、不删除购物车项。
    const productAfter = await prisma.product.findUniqueOrThrow({
      where: { id: created.product.id },
    });
    expect(productAfter.stock).toBe(10);
    expect(await prisma.cartItem.count({ where: { userId } })).toBe(1);
  });

  it("有历史订单的商品不能删除，只能下架；数据库外键同样兜底", async () => {
    const created = await createProductFromForm(
      productData({ slug: `${RUN_ID}-m504-has-order`.toLowerCase() }),
    );
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    productIds.push(created.product.id);
    const userId = await createTestUser("has-order");
    const orderId = `${RUN_ID}-m504-order`;
    orderIds.push(orderId);

    await prisma.order.create({
      data: {
        id: orderId,
        orderNo: `MM20991218${String(
          1000 + Math.floor(Math.random() * 8000),
        )}`,
        userId,
        status: "PENDING_SHIPMENT",
        recipientName: "测试收货人",
        recipientPhone: "13800138000",
        address: "云南省保山市隆阳区测试路 1 号",
        subtotalCents: 5800,
        shippingCents: 0,
        taxCents: 0,
        totalCents: 5800,
        paymentMethod: "MOCK",
        idempotencyKey: randomUUID(),
        items: {
          create: {
            productId: created.product.id,
            productName: "后台集成测试咖啡",
            productSpec: "200g",
            unitPriceCents: 5800,
            imageUrl: "/images/products/yunnan-baoshan-honey.webp",
            quantity: 1,
            lineTotalCents: 5800,
          },
        },
      },
    });

    const rejected = await deleteProductFromAdmin(created.product.id);
    expect(rejected).toEqual({
      ok: false,
      formError: "该商品存在历史订单，不能删除，请改为下架。",
    });
    expect(
      await prisma.product.findUnique({ where: { id: created.product.id } }),
    ).not.toBeNull();

    // 下架仍可成功，且历史订单快照不变。
    const deactivated = await setProductActiveFromAdmin(
      created.product.id,
      false,
    );
    expect(deactivated.ok).toBe(true);
    const item = await prisma.orderItem.findFirstOrThrow({
      where: { orderId },
    });
    expect(item.productName).toBe("后台集成测试咖啡");
    expect(item.unitPriceCents).toBe(5800);

    // 即使绕过应用层检查，数据库外键 onDelete: Restrict 也会拒绝删除。
    await expect(
      prisma.product.delete({ where: { id: created.product.id } }),
    ).rejects.toMatchObject({ code: "P2003" });
    expect(
      await prisma.product.findUnique({ where: { id: created.product.id } }),
    ).not.toBeNull();
  });

  it("无订单商品删除成功并级联清理购物车项；不存在与空 id 返回错误", async () => {
    const created = await createProductFromForm(
      productData({ slug: `${RUN_ID}-m504-delete`.toLowerCase() }),
    );
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    productIds.push(created.product.id);
    const userId = await createTestUser("delete");

    await prisma.cartItem.create({
      data: { userId, productId: created.product.id, quantity: 2 },
    });

    const deleted = await deleteProductFromAdmin(created.product.id);
    expect(deleted).toEqual({
      ok: true,
      product: {
        id: created.product.id,
        slug: `${RUN_ID}-m504-delete`.toLowerCase(),
      },
    });
    expect(
      await prisma.product.findUnique({ where: { id: created.product.id } }),
    ).toBeNull();
    expect(await prisma.cartItem.count({ where: { userId } })).toBe(0);

    expect(await deleteProductFromAdmin(created.product.id)).toEqual({
      ok: false,
      formError: "商品不存在或已被删除。",
    });
    expect(await deleteProductFromAdmin("  ")).toEqual({
      ok: false,
      formError: "商品不存在或已被删除。",
    });
  });
});
