import { describe, expect, it } from "vitest";
import {
  getMaxQuantity,
  getStockLabel,
  getStockStatus,
} from "@/lib/stock";

describe("库存状态与文案（M1-03）", () => {
  it("0 为售罄", () => {
    expect(getStockStatus(0)).toBe("SOLD_OUT");
    expect(getStockLabel(0)).toBe("售罄");
  });

  it("1~5 为低库存并显示剩余件数", () => {
    for (const stock of [1, 2, 3, 4, 5]) {
      expect(getStockStatus(stock)).toBe("LOW_STOCK");
      expect(getStockLabel(stock)).toBe(`仅剩 ${stock} 件`);
    }
  });

  it("大于 5 为有货", () => {
    for (const stock of [6, 12, 24, 999]) {
      expect(getStockStatus(stock)).toBe("IN_STOCK");
      expect(getStockLabel(stock)).toBe("有货");
    }
  });

  it("拒绝负数与非整数库存", () => {
    expect(() => getStockStatus(-1)).toThrow(RangeError);
    expect(() => getStockLabel(1.5)).toThrow(RangeError);
    expect(() => getStockLabel(Number.NaN)).toThrow(RangeError);
  });
});

describe("数量上限（M1-05）", () => {
  it("上限为 min(库存, 99)，售罄为 0", () => {
    expect(getMaxQuantity(0)).toBe(0);
    expect(getMaxQuantity(1)).toBe(1);
    expect(getMaxQuantity(3)).toBe(3);
    expect(getMaxQuantity(99)).toBe(99);
    expect(getMaxQuantity(100)).toBe(99);
    expect(getMaxQuantity(150)).toBe(99);
  });

  it("拒绝非法库存", () => {
    expect(() => getMaxQuantity(-1)).toThrow(RangeError);
    expect(() => getMaxQuantity(2.5)).toThrow(RangeError);
  });
});
