import { describe, expect, it } from "vitest";
import { formatPriceCents } from "@/lib/money";

describe("金额格式化（M1-02）", () => {
  it("把整数分格式化为保留两位小数的元", () => {
    expect(formatPriceCents(5800)).toBe("¥58.00");
    expect(formatPriceCents(3900)).toBe("¥39.00");
    expect(formatPriceCents(16800)).toBe("¥168.00");
  });

  it("正确处理零与不足一元的边界值", () => {
    expect(formatPriceCents(0)).toBe("¥0.00");
    expect(formatPriceCents(1)).toBe("¥0.01");
    expect(formatPriceCents(99)).toBe("¥0.99");
    expect(formatPriceCents(100)).toBe("¥1.00");
    expect(formatPriceCents(101)).toBe("¥1.01");
  });

  it("拒绝负数与非整数输入", () => {
    expect(() => formatPriceCents(-1)).toThrow(RangeError);
    expect(() => formatPriceCents(12.5)).toThrow(RangeError);
    expect(() => formatPriceCents(Number.NaN)).toThrow(RangeError);
    expect(() => formatPriceCents(Number.POSITIVE_INFINITY)).toThrow(
      RangeError,
    );
  });
});
