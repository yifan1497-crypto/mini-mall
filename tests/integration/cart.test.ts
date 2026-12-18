import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import {
  addProductToCart,
  clearCart,
  getCartForUser,
  getCartItemCountForUser,
  removeCartItem,
  updateCartItemQuantity,
} from "@/lib/cart-operations";

/**
 * 真实数据库上的购物车规则测试（只允许守卫测试分支）。
 */
const RUN_ID = `cart-test-${Date.now()}`;
const userIds: string[] = [];
const productIds: string[] = [];

async function createUser(label: string) {
  const id = `${RUN_ID}-user-${label}`;
  const now = new Date();

  await prisma.user.create({
    data: {
      id,
      name: `购物车测试-${label}`,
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
      name: `测试咖啡 ${input.slug}`,
      origin: "云南",
      process: "WASHED",
      roast: "LIGHT",
      flavorTags: ["测试风味"],
      weightGrams: 200,
      priceCents: input.priceCents ?? 5800,
      stock: input.stock,
      description: "购物车集成测试临时商品",
      imageUrl: "/images/products/yunnan-baoshan-honey.webp",
      isActive: input.isActive ?? true,
      isFeatured: false,
    },
  });
  productIds.push(product.id);
  return product;
}

afterAll(async () => {
  await prisma.cartItem.deleteMany({
    where: {
      OR: [
        { userId: { in: userIds } },
        { productId: { in: productIds } },
      ],
    },
  });
  if (userIds.length > 0) {
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  }
  if (productIds.length > 0) {
    await prisma.product.deleteMany({ where: { id: { in: productIds } } });
  }
  await prisma.$disconnect();
});

describe("购物车数据库操作（M2-03）", () => {
  let product24: { id: string; slug: string };
  let userA: { id: string };
  let userB: { id: string };

  beforeAll(async () => {
    userA = await createUser("a");
    userB = await createUser("b");
    product24 = await createProduct({ slug: "stock24", stock: 24 });
  });

  it("重复加购合并为唯一一行，并受数据库唯一约束保护", async () => {
    const first = await addProductToCart({
      userId: userA.id,
      slug: product24.slug,
      quantity: 5,
    });
    expect(first).toEqual({ ok: true, quantity: 5, adjusted: false });

    const second = await addProductToCart({
      userId: userA.id,
      slug: product24.slug,
      quantity: 5,
    });
    expect(second).toEqual({ ok: true, quantity: 10, adjusted: false });

    const rows = await prisma.cartItem.findMany({
      where: { userId: userA.id, productId: product24.id },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.quantity).toBe(10);

    await expect(
      prisma.cartItem.create({
        data: { userId: userA.id, productId: product24.id, quantity: 1 },
      }),
    ).rejects.toThrow();
  });

  it("不同用户的购物车互相隔离（同一账号跨设备共享同一行）", async () => {
    const forB = await addProductToCart({
      userId: userB.id,
      slug: product24.slug,
      quantity: 3,
    });
    expect(forB).toEqual({ ok: true, quantity: 3, adjusted: false });

    const totalRows = await prisma.cartItem.count({
      where: { productId: product24.id },
    });
    expect(totalRows).toBe(2);

    const cartB = await getCartForUser(userB.id);
    expect(cartB).toHaveLength(1);
    expect(cartB[0]?.quantity).toBe(3);
    expect(cartB[0]?.lineTotalCents).toBe(5800 * 3);

    // 同一用户再次读取（模拟另一设备）看到同一份数据。
    const cartA = await getCartForUser(userA.id);
    expect(cartA[0]?.quantity).toBe(10);
  });

  it("合并数量不超过 min(库存, 99)，被截断时 adjusted=true", async () => {
    const stock24User = await createUser("cap24");
    const cap24First = await addProductToCart({
      userId: stock24User.id,
      slug: product24.slug,
      quantity: 20,
    });
    expect(cap24First).toEqual({ ok: true, quantity: 20, adjusted: false });

    const cap24Second = await addProductToCart({
      userId: stock24User.id,
      slug: product24.slug,
      quantity: 10,
    });
    expect(cap24Second).toEqual({ ok: true, quantity: 24, adjusted: true });

    const stock150 = await createProduct({ slug: "stock150", stock: 150 });
    const cap99User = await createUser("cap99");
    const cap99First = await addProductToCart({
      userId: cap99User.id,
      slug: stock150.slug,
      quantity: 99,
    });
    expect(cap99First).toEqual({ ok: true, quantity: 99, adjusted: false });

    const cap99Second = await addProductToCart({
      userId: cap99User.id,
      slug: stock150.slug,
      quantity: 50,
    });
    expect(cap99Second).toEqual({ ok: true, quantity: 99, adjusted: true });

    const stock3 = await createProduct({ slug: "stock3", stock: 3 });
    const overStock = await addProductToCart({
      userId: cap99User.id,
      slug: stock3.slug,
      quantity: 5,
    });
    expect(overStock).toEqual({ ok: true, quantity: 3, adjusted: true });
  });

  it("拒绝不存在、已下架与售罄商品，非法数量返回错误", async () => {
    const inactive = await createProduct({
      slug: "inactive",
      stock: 10,
      isActive: false,
    });
    const soldOut = await createProduct({ slug: "soldout", stock: 0 });

    expect(
      await addProductToCart({
        userId: userA.id,
        slug: `${RUN_ID}-missing`,
        quantity: 1,
      }),
    ).toEqual({ ok: false, reason: "PRODUCT_NOT_FOUND" });
    expect(
      await addProductToCart({
        userId: userA.id,
        slug: inactive.slug,
        quantity: 1,
      }),
    ).toEqual({ ok: false, reason: "PRODUCT_INACTIVE" });
    expect(
      await addProductToCart({
        userId: userA.id,
        slug: soldOut.slug,
        quantity: 1,
      }),
    ).toEqual({ ok: false, reason: "SOLD_OUT" });
    expect(
      await addProductToCart({
        userId: userA.id,
        slug: product24.slug,
        quantity: 0,
      }),
    ).toEqual({ ok: false, reason: "INVALID_QUANTITY" });

    const created = await prisma.cartItem.count({
      where: {
        userId: userA.id,
        productId: { in: [inactive.id, soldOut.id] },
      },
    });
    expect(created).toBe(0);
  });

  it("改数量/删除按用户归属校验，并截断库存上限", async () => {
    const product = await createProduct({ slug: "update-own", stock: 5 });
    const owner = await createUser("owner");
    const other = await createUser("other");

    await addProductToCart({
      userId: owner.id,
      slug: product.slug,
      quantity: 3,
    });
    await addProductToCart({
      userId: other.id,
      slug: product.slug,
      quantity: 2,
    });

    const ownerItem = await prisma.cartItem.findFirstOrThrow({
      where: { userId: owner.id, productId: product.id },
    });
    const otherItem = await prisma.cartItem.findFirstOrThrow({
      where: { userId: other.id, productId: product.id },
    });

    // 不能修改/删除他人的购物车项。
    expect(
      await updateCartItemQuantity({
        userId: owner.id,
        itemId: otherItem.id,
        quantity: 4,
      }),
    ).toEqual({ ok: false, reason: "ITEM_NOT_FOUND" });
    const otherAfter = await prisma.cartItem.findUniqueOrThrow({
      where: { id: otherItem.id },
    });
    expect(otherAfter.quantity).toBe(2);

    // 超过库存时截断。
    expect(
      await updateCartItemQuantity({
        userId: owner.id,
        itemId: ownerItem.id,
        quantity: 10,
      }),
    ).toEqual({ ok: true, quantity: 5, adjusted: true });
    expect(
      (
        await prisma.cartItem.findUniqueOrThrow({
          where: { id: ownerItem.id },
        })
      ).quantity,
    ).toBe(5);

    // 非法数量拒绝。
    expect(
      await updateCartItemQuantity({
        userId: owner.id,
        itemId: ownerItem.id,
        quantity: 0,
      }),
    ).toEqual({ ok: false, reason: "INVALID_QUANTITY" });
    expect(
      await updateCartItemQuantity({
        userId: owner.id,
        itemId: ownerItem.id,
        quantity: 100,
      }),
    ).toEqual({ ok: false, reason: "INVALID_QUANTITY" });

    // 下架 / 售罄 / 库存不足状态。
    await prisma.product.update({
      where: { id: product.id },
      data: { isActive: false },
    });
    const inactiveCart = await getCartForUser(owner.id);
    expect(inactiveCart[0]?.availability).toBe("INACTIVE");
    expect(
      await updateCartItemQuantity({
        userId: owner.id,
        itemId: ownerItem.id,
        quantity: 2,
      }),
    ).toEqual({ ok: false, reason: "ITEM_INACTIVE" });

    await prisma.product.update({
      where: { id: product.id },
      data: { isActive: true, stock: 0 },
    });
    expect((await getCartForUser(owner.id))[0]?.availability).toBe("SOLD_OUT");
    expect(
      await updateCartItemQuantity({
        userId: owner.id,
        itemId: ownerItem.id,
        quantity: 1,
      }),
    ).toEqual({ ok: false, reason: "ITEM_SOLD_OUT" });

    await prisma.product.update({
      where: { id: product.id },
      data: { stock: 3 },
    });
    expect((await getCartForUser(owner.id))[0]?.availability).toBe(
      "INSUFFICIENT_STOCK",
    );

    // 删除归属：不能用别人的 itemId，也不能删除他人商品。
    expect(
      await removeCartItem({ userId: owner.id, itemId: otherItem.id }),
    ).toEqual({ ok: false, reason: "ITEM_NOT_FOUND" });
    expect(
      await prisma.cartItem.count({ where: { id: otherItem.id } }),
    ).toBe(1);

    expect(
      await removeCartItem({ userId: owner.id, itemId: ownerItem.id }),
    ).toEqual({ ok: true });
    expect(
      await removeCartItem({ userId: owner.id, itemId: ownerItem.id }),
    ).toEqual({ ok: false, reason: "ITEM_NOT_FOUND" });
  });

  it("清空购物车只删除当前用户的项", async () => {
    const product = await createProduct({ slug: "clear", stock: 10 });
    const clearA = await createUser("clear-a");
    const clearB = await createUser("clear-b");

    await addProductToCart({
      userId: clearA.id,
      slug: product.slug,
      quantity: 2,
    });
    await addProductToCart({
      userId: clearB.id,
      slug: product.slug,
      quantity: 4,
    });

    const result = await clearCart(clearA.id);
    expect(result.deletedCount).toBe(1);
    expect(await getCartForUser(clearA.id)).toHaveLength(0);
    expect((await getCartForUser(clearB.id))[0]?.quantity).toBe(4);
  });

  it("购物车角标件数为当前用户各商品数量之和", async () => {
    const product = await createProduct({ slug: "count", stock: 10 });
    const user = await createUser("count");
    const other = await createUser("count-other");

    expect(await getCartItemCountForUser(user.id)).toBe(0);

    await addProductToCart({ userId: user.id, slug: product.slug, quantity: 2 });
    await addProductToCart({ userId: user.id, slug: product.slug, quantity: 3 });
    expect(await getCartItemCountForUser(user.id)).toBe(5);
    expect(await getCartItemCountForUser(other.id)).toBe(0);

    await clearCart(user.id);
    expect(await getCartItemCountForUser(user.id)).toBe(0);
  });
});
