import { describe, expect, it } from "vitest";
import {
  calculateCartSummary,
  calculateLineTotalCents,
  clampCartQuantity,
  formatCartBadgeCount,
  getCartAvailabilityMessage,
  getCartItemAvailability,
  isCartItemPurchasable,
  mergeCartQuantity,
  parseCartQuantity,
} from "@/lib/cart";

describe("购物车数量解析与合并（M2-03）", () => {
  it("parseCartQuantity 只接受 1~99 的整数", () => {
    expect(parseCartQuantity("1")).toBe(1);
    expect(parseCartQuantity(" 99 ")).toBe(99);
    expect(parseCartQuantity(5)).toBe(5);

    for (const invalid of [
      "0",
      "100",
      "-1",
      "1.5",
      "2a",
      "",
      "  ",
      "1e2",
      null,
      undefined,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.MAX_SAFE_INTEGER + 1,
    ]) {
      expect(parseCartQuantity(invalid), String(invalid)).toBeNull();
    }
  });

  it("同一商品重复加购合并数量", () => {
    expect(mergeCartQuantity(0, 3, 24)).toEqual({
      quantity: 3,
      adjusted: false,
    });
    expect(mergeCartQuantity(3, 2, 24)).toEqual({
      quantity: 5,
      adjusted: false,
    });
    expect(mergeCartQuantity(20, 4, 24)).toEqual({
      quantity: 24,
      adjusted: false,
    });
  });

  it("合并数量不超过 min(库存, 99) 并标记 adjusted", () => {
    expect(mergeCartQuantity(20, 10, 24)).toEqual({
      quantity: 24,
      adjusted: true,
    });
    expect(mergeCartQuantity(24, 1, 24)).toEqual({
      quantity: 24,
      adjusted: true,
    });
    expect(mergeCartQuantity(0, 99, 150)).toEqual({
      quantity: 99,
      adjusted: false,
    });
    expect(mergeCartQuantity(99, 1, 150)).toEqual({
      quantity: 99,
      adjusted: true,
    });
    expect(mergeCartQuantity(0, 5, 3)).toEqual({
      quantity: 3,
      adjusted: true,
    });
  });

  it("修改数量时按库存与 99 截断并拒绝非法输入", () => {
    expect(clampCartQuantity(5, 24)).toEqual({ quantity: 5, adjusted: false });
    expect(clampCartQuantity(10, 3)).toEqual({ quantity: 3, adjusted: true });
    expect(clampCartQuantity(99, 150)).toEqual({
      quantity: 99,
      adjusted: false,
    });
    expect(() => clampCartQuantity(0, 10)).toThrow(RangeError);
    expect(() => clampCartQuantity(100, 150)).toThrow(RangeError);
    expect(() => clampCartQuantity(1.5, 10)).toThrow(RangeError);
    expect(() => mergeCartQuantity(0, 0, 10)).toThrow(RangeError);
    expect(() => mergeCartQuantity(0, 1, -1)).toThrow(RangeError);
  });

  it("合并 / 截断函数拒绝非法已有数量或库存", () => {
    expect(() => mergeCartQuantity(-1, 1, 10)).toThrow(RangeError);
    expect(() => mergeCartQuantity(0, 1.5, 10)).toThrow(RangeError);
    expect(() => clampCartQuantity(1, -1)).toThrow(RangeError);
    expect(() => clampCartQuantity(1, 1.5)).toThrow(RangeError);
  });
});

describe("购物车可用状态与金额（M2-03）", () => {
  it("商品下架、售罄、库存不足与可购买状态", () => {
    expect(
      getCartItemAvailability({ quantity: 2, isActive: true, stock: 5 }),
    ).toBe("AVAILABLE");
    expect(
      getCartItemAvailability({ quantity: 2, isActive: false, stock: 5 }),
    ).toBe("INACTIVE");
    expect(
      getCartItemAvailability({ quantity: 2, isActive: false, stock: 0 }),
    ).toBe("INACTIVE");
    expect(
      getCartItemAvailability({ quantity: 2, isActive: true, stock: 0 }),
    ).toBe("SOLD_OUT");
    expect(
      getCartItemAvailability({ quantity: 6, isActive: true, stock: 5 }),
    ).toBe("INSUFFICIENT_STOCK");
  });

  it("可购买判断与提示文案", () => {
    expect(
      isCartItemPurchasable({ quantity: 2, isActive: true, stock: 5 }),
    ).toBe(true);
    expect(
      isCartItemPurchasable({ quantity: 6, isActive: true, stock: 5 }),
    ).toBe(false);

    expect(
      getCartAvailabilityMessage({ quantity: 2, isActive: true, stock: 5 }),
    ).toBe("");
    expect(
      getCartAvailabilityMessage({ quantity: 2, isActive: false, stock: 5 }),
    ).toBe("商品已下架，不可购买");
    expect(
      getCartAvailabilityMessage({ quantity: 2, isActive: true, stock: 0 }),
    ).toBe("已售罄，请删除");
    expect(
      getCartAvailabilityMessage({ quantity: 6, isActive: true, stock: 5 }),
    ).toBe("库存仅剩 5 件");

    expect(() =>
      getCartItemAvailability({ quantity: 0, isActive: true, stock: 5 }),
    ).toThrow(RangeError);
    expect(() =>
      getCartItemAvailability({ quantity: 1, isActive: true, stock: -1 }),
    ).toThrow(RangeError);
  });

  it("小计与总计（整数分）计算正确，默认包邮无税", () => {
    expect(calculateLineTotalCents(5800, 3)).toBe(17400);

    expect(
      calculateCartSummary([
        { priceCents: 5800, quantity: 2 },
        { priceCents: 12800, quantity: 1 },
      ]),
    ).toEqual({
      lineCount: 2,
      itemCount: 3,
      subtotalCents: 24400,
      shippingCents: 0,
      taxCents: 0,
      totalCents: 24400,
    });

    expect(calculateCartSummary([])).toEqual({
      lineCount: 0,
      itemCount: 0,
      subtotalCents: 0,
      shippingCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it("金额辅助函数拒绝负数与非整数输入", () => {
    expect(() => calculateLineTotalCents(-1, 1)).toThrow(RangeError);
    expect(() => calculateLineTotalCents(100, 0)).toThrow(RangeError);
    expect(() => calculateLineTotalCents(100, 1.5)).toThrow(RangeError);
  });
});

describe("购物车角标计数（M2-04）", () => {
  it("0~99 显示原数字，超过 99 显示 99+，拒绝非法输入", () => {
    expect(formatCartBadgeCount(0)).toBe("0");
    expect(formatCartBadgeCount(1)).toBe("1");
    expect(formatCartBadgeCount(99)).toBe("99");
    expect(formatCartBadgeCount(100)).toBe("99+");
    expect(formatCartBadgeCount(999)).toBe("99+");

    for (const invalid of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => formatCartBadgeCount(invalid), String(invalid)).toThrow(
        RangeError,
      );
    }
  });
});
