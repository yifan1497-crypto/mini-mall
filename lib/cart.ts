import { MAX_ORDER_QUANTITY } from "@/lib/stock";

export { MAX_ORDER_QUANTITY };

export const CART_QUANTITY_MIN = 1;
export const CART_QUANTITY_MAX = MAX_ORDER_QUANTITY;

export type AddToCartState =
  | { status: "idle" }
  | {
      status: "success";
      message: string;
      quantity: number;
      adjusted: boolean;
    }
  | { status: "error"; message: string };

export type CartItemActionState =
  | { status: "idle" }
  | {
      status: "success";
      message: string;
      quantity?: number;
      adjusted?: boolean;
    }
  | { status: "error"; message: string };

export type CartItemAvailability =
  | "AVAILABLE"
  | "INACTIVE"
  | "SOLD_OUT"
  | "INSUFFICIENT_STOCK";

export type CartSummary = {
  lineCount: number;
  itemCount: number;
  subtotalCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
};

function assertNonNegativeInteger(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${label}必须是非负整数`);
  }
}

function assertPositiveQuantity(value: number): void {
  if (!Number.isSafeInteger(value) || value < CART_QUANTITY_MIN) {
    throw new RangeError("购物车数量必须为正整数");
  }
}

/**
 * 导航角标文案：显示购物车总件数，超过 99 件显示 99+。
 */
export function formatCartBadgeCount(count: number): string {
  assertNonNegativeInteger(count, "购物车件数");
  return count > CART_QUANTITY_MAX ? "99+" : String(count);
}

/** 解析表单中的数量：仅接受 1~99 的整数（数字或纯数字字符串）。 */
export function parseCartQuantity(value: unknown): number | null {
  let parsed: number;

  if (typeof value === "number") {
    parsed = value;
  } else if (typeof value === "string") {
    const trimmed = value.trim();
    if (!/^\d+$/.test(trimmed)) {
      return null;
    }
    parsed = Number(trimmed);
  } else {
    return null;
  }

  if (
    !Number.isSafeInteger(parsed) ||
    parsed < CART_QUANTITY_MIN ||
    parsed > CART_QUANTITY_MAX
  ) {
    return null;
  }

  return parsed;
}

/**
 * 同一商品重复加购时合并数量，并截断到 min(库存, 99)。
 * adjusted 表示本次请求是否被上限截断。
 */
export function mergeCartQuantity(
  existingQuantity: number,
  addedQuantity: number,
  stock: number,
): { quantity: number; adjusted: boolean } {
  assertNonNegativeInteger(existingQuantity, "已有数量");
  assertPositiveQuantity(addedQuantity);
  assertNonNegativeInteger(stock, "库存");

  const maxQuantity = Math.min(stock, CART_QUANTITY_MAX);
  const requestedTotal = existingQuantity + addedQuantity;
  const quantity = Math.min(requestedTotal, maxQuantity);

  return { quantity, adjusted: requestedTotal > maxQuantity };
}

/** 修改购物车数量时按 min(库存, 99) 截断。 */
export function clampCartQuantity(
  desiredQuantity: number,
  stock: number,
): { quantity: number; adjusted: boolean } {
  assertPositiveQuantity(desiredQuantity);
  if (desiredQuantity > CART_QUANTITY_MAX) {
    throw new RangeError(`购物车数量不能超过 ${CART_QUANTITY_MAX}`);
  }
  assertNonNegativeInteger(stock, "库存");

  const quantity = Math.min(desiredQuantity, stock);
  return { quantity, adjusted: desiredQuantity > stock };
}

/**
 * 购物车项是否可购买：
 * 下架优先标记 INACTIVE；库存为 0 标记 SOLD_OUT；
 * 库存低于购物车数量标记 INSUFFICIENT_STOCK。
 */
export function getCartItemAvailability(input: {
  quantity: number;
  isActive: boolean;
  stock: number;
}): CartItemAvailability {
  assertPositiveQuantity(input.quantity);
  assertNonNegativeInteger(input.stock, "库存");

  if (!input.isActive) {
    return "INACTIVE";
  }
  if (input.stock === 0) {
    return "SOLD_OUT";
  }
  if (input.quantity > input.stock) {
    return "INSUFFICIENT_STOCK";
  }
  return "AVAILABLE";
}

export function isCartItemPurchasable(input: {
  quantity: number;
  isActive: boolean;
  stock: number;
}): boolean {
  return getCartItemAvailability(input) === "AVAILABLE";
}

/** 购物车项不可购买时的提示文案；可购买时返回空字符串。 */
export function getCartAvailabilityMessage(input: {
  quantity: number;
  isActive: boolean;
  stock: number;
}): string {
  const availability = getCartItemAvailability(input);

  if (availability === "INACTIVE") {
    return "商品已下架，不可购买";
  }
  if (availability === "SOLD_OUT") {
    return "已售罄，请删除";
  }
  if (availability === "INSUFFICIENT_STOCK") {
    return `库存仅剩 ${input.stock} 件`;
  }
  return "";
}

/** 小计 = 单价（分）× 数量。 */
export function calculateLineTotalCents(
  unitPriceCents: number,
  quantity: number,
): number {
  assertNonNegativeInteger(unitPriceCents, "单价");
  assertPositiveQuantity(quantity);

  const total = unitPriceCents * quantity;

  if (!Number.isSafeInteger(total)) {
    throw new RangeError("金额超出安全整数范围");
  }

  return total;
}

/** 购物车总计：总件数、商品小计之和；默认包邮、无税费。 */
export function calculateCartSummary(
  items: Array<{ priceCents: number; quantity: number }>,
): CartSummary {
  let itemCount = 0;
  let subtotalCents = 0;

  for (const item of items) {
    itemCount += item.quantity;
    subtotalCents += calculateLineTotalCents(item.priceCents, item.quantity);
  }

  if (!Number.isSafeInteger(itemCount) || !Number.isSafeInteger(subtotalCents)) {
    throw new RangeError("金额超出安全整数范围");
  }

  const shippingCents = 0;
  const taxCents = 0;

  return {
    lineCount: items.length,
    itemCount,
    subtotalCents,
    shippingCents,
    taxCents,
    totalCents: subtotalCents + shippingCents + taxCents,
  };
}
