import {
  calculateLineTotalCents,
  clampCartQuantity,
  CART_QUANTITY_MAX,
  CART_QUANTITY_MIN,
  getCartItemAvailability,
  mergeCartQuantity,
  type CartItemAvailability,
} from "@/lib/cart";
import { prisma } from "@/lib/db";

export type CartFailureReason =
  | "INVALID_QUANTITY"
  | "PRODUCT_NOT_FOUND"
  | "PRODUCT_INACTIVE"
  | "SOLD_OUT"
  | "ITEM_NOT_FOUND"
  | "ITEM_INACTIVE"
  | "ITEM_SOLD_OUT";

export type CartMutationResult =
  | { ok: true; quantity: number; adjusted: boolean }
  | { ok: false; reason: CartFailureReason };

export type CartItemWithProduct = {
  id: string;
  quantity: number;
  lineTotalCents: number;
  availability: CartItemAvailability;
  product: {
    slug: string;
    name: string;
    weightGrams: number;
    priceCents: number;
    stock: number;
    imageUrl: string;
    isActive: boolean;
  };
};

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

function isValidQuantity(quantity: number): boolean {
  return (
    Number.isSafeInteger(quantity) &&
    quantity >= CART_QUANTITY_MIN &&
    quantity <= CART_QUANTITY_MAX
  );
}

/**
 * 加购：校验商品存在/上架/有库存，同一用户同一商品合并数量并截断到
 * min(库存, 99)。利用 (userId, productId) 唯一约束保证只有一行。
 */
export async function addProductToCart(input: {
  userId: string;
  slug: string;
  quantity: number;
}): Promise<CartMutationResult> {
  if (!isValidQuantity(input.quantity)) {
    return { ok: false, reason: "INVALID_QUANTITY" };
  }

  const product = await prisma.product.findUnique({
    where: { slug: input.slug },
    select: { id: true, isActive: true, stock: true },
  });

  if (!product) {
    return { ok: false, reason: "PRODUCT_NOT_FOUND" };
  }
  if (!product.isActive) {
    return { ok: false, reason: "PRODUCT_INACTIVE" };
  }
  if (product.stock <= 0) {
    return { ok: false, reason: "SOLD_OUT" };
  }

  const where = {
    userId_productId: {
      userId: input.userId,
      productId: product.id,
    },
  };

  // 唯一约束保证只有一行；更新时用 quantity 做乐观并发条件，
  // 并发首次写入冲突（P2002）或并发修改导致条件不满足时重读重试。
  const maxAttempts = 5;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const existing = await prisma.cartItem.findUnique({
      where,
      select: { id: true, quantity: true },
    });

    if (!existing) {
      const merged = mergeCartQuantity(0, input.quantity, product.stock);

      try {
        await prisma.cartItem.create({
          data: {
            userId: input.userId,
            productId: product.id,
            quantity: merged.quantity,
          },
        });

        return {
          ok: true as const,
          quantity: merged.quantity,
          adjusted: merged.adjusted,
        };
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          continue;
        }
        throw error;
      }
    }

    const merged = mergeCartQuantity(
      existing.quantity,
      input.quantity,
      product.stock,
    );

    if (merged.quantity === existing.quantity) {
      return {
        ok: true as const,
        quantity: merged.quantity,
        adjusted: merged.adjusted,
      };
    }

    const updated = await prisma.cartItem.updateMany({
      where: {
        id: existing.id,
        userId: input.userId,
        quantity: existing.quantity,
      },
      data: { quantity: merged.quantity },
    });

    if (updated.count === 1) {
      return {
        ok: true as const,
        quantity: merged.quantity,
        adjusted: merged.adjusted,
      };
    }
  }

  throw new Error("购物车更新冲突，请稍后重试。");
}

/**
 * 修改数量：只允许操作当前用户自己的购物车项；
 * 商品下架或售罄时拒绝，超过库存/99 时截断并标记 adjusted。
 */
export async function updateCartItemQuantity(input: {
  userId: string;
  itemId: string;
  quantity: number;
}): Promise<CartMutationResult> {
  if (!isValidQuantity(input.quantity)) {
    return { ok: false, reason: "INVALID_QUANTITY" };
  }

  const item = await prisma.cartItem.findFirst({
    where: { id: input.itemId, userId: input.userId },
    select: {
      id: true,
      product: { select: { isActive: true, stock: true } },
    },
  });

  if (!item) {
    return { ok: false, reason: "ITEM_NOT_FOUND" };
  }
  if (!item.product.isActive) {
    return { ok: false, reason: "ITEM_INACTIVE" };
  }
  if (item.product.stock <= 0) {
    return { ok: false, reason: "ITEM_SOLD_OUT" };
  }

  const clamped = clampCartQuantity(input.quantity, item.product.stock);

  const updated = await prisma.cartItem.updateMany({
    where: { id: input.itemId, userId: input.userId },
    data: { quantity: clamped.quantity },
  });

  if (updated.count === 0) {
    return { ok: false, reason: "ITEM_NOT_FOUND" };
  }

  return { ok: true, quantity: clamped.quantity, adjusted: clamped.adjusted };
}

/** 删除单个购物车项；按 userId 过滤，不能删除他人的项。 */
export async function removeCartItem(input: {
  userId: string;
  itemId: string;
}): Promise<{ ok: true } | { ok: false; reason: "ITEM_NOT_FOUND" }> {
  if (!input.itemId) {
    return { ok: false, reason: "ITEM_NOT_FOUND" };
  }

  const deleted = await prisma.cartItem.deleteMany({
    where: { id: input.itemId, userId: input.userId },
  });

  if (deleted.count === 0) {
    return { ok: false, reason: "ITEM_NOT_FOUND" };
  }

  return { ok: true };
}

/** 清空当前用户的购物车，不影响其他用户。 */
export async function clearCart(userId: string): Promise<{ deletedCount: number }> {
  const deleted = await prisma.cartItem.deleteMany({
    where: { userId },
  });

  return { deletedCount: deleted.count };
}

/** 当前用户购物车总件数（各商品数量之和），用于导航角标。 */
export async function getCartItemCountForUser(
  userId: string,
): Promise<number> {
  const result = await prisma.cartItem.aggregate({
    where: { userId },
    _sum: { quantity: true },
  });

  return result._sum.quantity ?? 0;
}

/** 读取当前用户购物车并附带小计与库存/下架可用状态。 */
export async function getCartForUser(
  userId: string,
): Promise<CartItemWithProduct[]> {
  const items = await prisma.cartItem.findMany({
    where: { userId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      quantity: true,
      product: {
        select: {
          slug: true,
          name: true,
          weightGrams: true,
          priceCents: true,
          stock: true,
          imageUrl: true,
          isActive: true,
        },
      },
    },
  });

  return items.map((item) => ({
    id: item.id,
    quantity: item.quantity,
    lineTotalCents: calculateLineTotalCents(
      item.product.priceCents,
      item.quantity,
    ),
    availability: getCartItemAvailability({
      quantity: item.quantity,
      isActive: item.product.isActive,
      stock: item.product.stock,
    }),
    product: item.product,
  }));
}
