import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import type { ProductFormData } from "@/lib/admin-product-form";
import {
  createProductFromForm,
  updateProductFromForm,
} from "@/lib/admin-product-operations";
import { prisma } from "@/lib/db";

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
