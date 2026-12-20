import { describe, expect, it } from "vitest";
import {
  formatOrderDateTime,
  formatOrderNo,
  getNextOrderStatus,
  getOrderDateKey,
  getOrderStatusLabel,
  getOrderStatusSavedNotice,
  getPaymentMethodLabel,
  isAllowedOrderStatusTransition,
  isOrderStatus,
  isValidIdempotencyKey,
  ORDER_STATUSES,
} from "@/lib/orders";

describe("订单号与幂等键规则（M3-03）", () => {
  it("订单日期按 Asia/Shanghai 时区计算（UTC 跨日边界）", () => {
    expect(getOrderDateKey(new Date("2026-12-17T15:59:59.000Z"))).toBe(
      "20261217",
    );
    expect(getOrderDateKey(new Date("2026-12-17T16:00:00.000Z"))).toBe(
      "20261218",
    );
    expect(getOrderDateKey(new Date("2026-12-18T02:30:00.000Z"))).toBe(
      "20261218",
    );
    // 显式时区可覆盖，便于测试与其他地区使用。
    expect(
      getOrderDateKey(new Date("2026-12-17T16:00:00.000Z"), "UTC"),
    ).toBe("20261217");
  });

  it("非法日期抛出 RangeError", () => {
    expect(() => getOrderDateKey(new Date(Number.NaN))).toThrow(RangeError);
    expect(() => getOrderDateKey(new Date("invalid"))).toThrow(RangeError);
  });

  it("订单号格式为 MM + YYYYMMDD + 左补零序号，超过 9999 保留完整序号", () => {
    expect(formatOrderNo("20261218", 1)).toBe("MM202612180001");
    expect(formatOrderNo("20261218", 42)).toBe("MM202612180042");
    expect(formatOrderNo("20261218", 999)).toBe("MM202612180999");
    expect(formatOrderNo("20261218", 9999)).toBe("MM202612189999");
    expect(formatOrderNo("20261218", 12345)).toBe("MM2026121812345");
  });

  it("非法日期键与序号抛出 RangeError", () => {
    for (const invalidDate of ["", "2026-12-18", "2026121", "202612180"]) {
      expect(() => formatOrderNo(invalidDate, 1)).toThrow(RangeError);
    }
    for (const invalidSeq of [0, -1, 1.5, Number.NaN, Number.MAX_SAFE_INTEGER + 1]) {
      expect(() => formatOrderNo("20261218", invalidSeq)).toThrow(RangeError);
    }
  });

  it("幂等键只接受 UUID 格式字符串", () => {
    expect(
      isValidIdempotencyKey("123e4567-e89b-42d3-a456-426614174000"),
    ).toBe(true);
    expect(
      isValidIdempotencyKey("123E4567-E89B-42D3-A456-426614174000"),
    ).toBe(true);

    for (const invalid of [
      "",
      "not-a-key",
      "123e4567e89b42d3a456426614174000",
      "123e4567-e89b-42d3-a456-426614174000-extra",
      "123e4567-e89b-42d3-a456-42661417400g",
      "123e4567-e89b-42d3-a456-426614174000;drop",
      null,
      undefined,
      123,
    ]) {
      expect(isValidIdempotencyKey(invalid), String(invalid)).toBe(false);
    }
  });
});

describe("订单展示辅助（M3-04）", () => {
  it("订单状态与支付方式文案", () => {
    expect(getOrderStatusLabel("PENDING_SHIPMENT")).toBe("待发货");
    expect(getOrderStatusLabel("SHIPPED")).toBe("已发货");
    expect(getOrderStatusLabel("COMPLETED")).toBe("已完成");
    expect(getOrderStatusLabel("CANCELLED")).toBe("已取消");
    expect(getOrderStatusLabel("UNKNOWN")).toBe("UNKNOWN");
    expect(getPaymentMethodLabel("MOCK")).toBe("模拟支付");
    expect(getPaymentMethodLabel("OTHER")).toBe("OTHER");
  });

  it("订单时间按 Asia/Shanghai 格式化为 YYYY-MM-DD HH:mm", () => {
    expect(formatOrderDateTime(new Date("2026-12-17T16:05:00.000Z"))).toBe(
      "2026-12-18 00:05",
    );
    expect(formatOrderDateTime(new Date("2026-12-18T02:30:00.000Z"))).toBe(
      "2026-12-18 10:30",
    );
    expect(() => formatOrderDateTime(new Date("invalid"))).toThrow(RangeError);
  });
});

describe("订单状态流转规则（M5-06）", () => {
  it("状态枚举与类型守卫", () => {
    expect(ORDER_STATUSES).toEqual([
      "PENDING_SHIPMENT",
      "SHIPPED",
      "COMPLETED",
      "CANCELLED",
    ]);
    for (const status of ORDER_STATUSES) {
      expect(isOrderStatus(status)).toBe(true);
    }
    for (const invalid of ["", "pending_shipment", "UNKNOWN", null, undefined, 1]) {
      expect(isOrderStatus(invalid), String(invalid)).toBe(false);
    }
  });

  it("只允许 待发货 → 已发货 → 已完成 单向前进一步", () => {
    expect(getNextOrderStatus("PENDING_SHIPMENT")).toBe("SHIPPED");
    expect(getNextOrderStatus("SHIPPED")).toBe("COMPLETED");
    expect(getNextOrderStatus("COMPLETED")).toBeNull();
    expect(getNextOrderStatus("CANCELLED")).toBeNull();
    expect(getNextOrderStatus("UNKNOWN")).toBeNull();

    expect(
      isAllowedOrderStatusTransition("PENDING_SHIPMENT", "SHIPPED"),
    ).toBe(true);
    expect(isAllowedOrderStatusTransition("SHIPPED", "COMPLETED")).toBe(true);

    // 跳级、回退、同状态、从终态出发、未知状态均禁止。
    for (const [from, to] of [
      ["PENDING_SHIPMENT", "COMPLETED"],
      ["SHIPPED", "PENDING_SHIPMENT"],
      ["COMPLETED", "SHIPPED"],
      ["CANCELLED", "SHIPPED"],
      ["PENDING_SHIPMENT", "PENDING_SHIPMENT"],
      ["PENDING_SHIPMENT", "CANCELLED"],
      ["UNKNOWN", "SHIPPED"],
      ["PENDING_SHIPMENT", "UNKNOWN"],
    ]) {
      expect(isAllowedOrderStatusTransition(from, to), `${from} -> ${to}`).toBe(
        false,
      );
    }
  });

  it("状态更新提示只识别白名单键", () => {
    expect(getOrderStatusSavedNotice("shipped")).toBe("订单已标记为已发货。");
    expect(getOrderStatusSavedNotice("completed")).toBe("订单已标记为已完成。");
    expect(getOrderStatusSavedNotice("cancelled")).toBe(
      "订单已取消，库存已回补。",
    );
    for (const invalid of ["", "deleted", "toString", undefined, ["shipped"]]) {
      expect(getOrderStatusSavedNotice(invalid)).toBeNull();
    }
  });
});
