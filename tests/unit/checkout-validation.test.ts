import { describe, expect, it } from "vitest";
import {
  CHECKOUT_NOTICES,
  getCheckoutNoticeMessage,
  parseShippingInput,
  shippingSchema,
} from "@/lib/checkout-validation";

const VALID_INPUT = {
  name: "张三",
  phone: "13800138000",
  address: "云南省保山市隆阳区某路 1 号",
};

describe("结算收货信息校验（M3-01）", () => {
  it("合法输入通过并去除首尾空格", () => {
    const result = parseShippingInput({
      name: "  张三  ",
      phone: " 13800138000 ",
      address: "  云南省保山市隆阳区某路 1 号  ",
    });

    expect(result).toEqual({
      ok: true,
      data: {
        name: "张三",
        phone: "13800138000",
        address: "云南省保山市隆阳区某路 1 号",
      },
    });
  });

  it("姓名字段边界：2 与 30 字符通过，缺失/1 与 31 字符被拒绝", () => {
    expect(
      parseShippingInput({ ...VALID_INPUT, name: "张三" }).ok,
    ).toBe(true);
    expect(
      parseShippingInput({ ...VALID_INPUT, name: "张".repeat(30) }).ok,
    ).toBe(true);

    const empty = parseShippingInput({ ...VALID_INPUT, name: "   " });
    expect(empty.ok).toBe(false);
    if (!empty.ok) {
      expect(empty.fieldErrors.name).toBe("请填写收货人姓名。");
    }

    const tooShort = parseShippingInput({ ...VALID_INPUT, name: "张" });
    expect(tooShort.ok).toBe(false);
    if (!tooShort.ok) {
      expect(tooShort.fieldErrors.name).toBe("姓名需为 2~30 个字符。");
    }

    const tooLong = parseShippingInput({
      ...VALID_INPUT,
      name: "张".repeat(31),
    });
    expect(tooLong.ok).toBe(false);
    if (!tooLong.ok) {
      expect(tooLong.fieldErrors.name).toBe("姓名需为 2~30 个字符。");
    }
  });

  it("手机号必须是 11 位数字，拒绝缺失、非数字与错误长度", () => {
    for (const invalid of [
      "",
      "   ",
      "1234567890",
      "123456789012",
      "1380013800a",
      "138 0013 8000",
      "138-0013-800",
      "1380013800.0",
    ]) {
      const result = parseShippingInput({ ...VALID_INPUT, phone: invalid });
      expect(result.ok, JSON.stringify(invalid)).toBe(false);
      if (!result.ok) {
        expect(result.fieldErrors.phone).toBe(
          invalid.trim() === ""
            ? "请填写手机号。"
            : "手机号需为 11 位数字。",
        );
      }
    }
  });

  it("地址字段边界：5 与 200 字符通过，缺失/4 与 201 字符被拒绝", () => {
    expect(
      parseShippingInput({ ...VALID_INPUT, address: "一二三四五" }).ok,
    ).toBe(true);
    expect(
      parseShippingInput({ ...VALID_INPUT, address: "地".repeat(200) }).ok,
    ).toBe(true);

    const empty = parseShippingInput({ ...VALID_INPUT, address: "  " });
    expect(empty.ok).toBe(false);
    if (!empty.ok) {
      expect(empty.fieldErrors.address).toBe("请填写收货地址。");
    }

    const tooShort = parseShippingInput({
      ...VALID_INPUT,
      address: "一二三四",
    });
    expect(tooShort.ok).toBe(false);
    if (!tooShort.ok) {
      expect(tooShort.fieldErrors.address).toBe("地址需为 5~200 个字符。");
    }

    const tooLong = parseShippingInput({
      ...VALID_INPUT,
      address: "地".repeat(201),
    });
    expect(tooLong.ok).toBe(false);
    if (!tooLong.ok) {
      expect(tooLong.fieldErrors.address).toBe("地址需为 5~200 个字符。");
    }
  });

  it("多个字段同时非法时逐个定位，并回填清洗后的输入值", () => {
    const result = parseShippingInput({
      name: " a ",
      phone: "123",
      address: " 短 ",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.fieldErrors).toEqual({
        name: "姓名需为 2~30 个字符。",
        phone: "手机号需为 11 位数字。",
        address: "地址需为 5~200 个字符。",
      });
      expect(result.values).toEqual({
        name: "a",
        phone: "123",
        address: "短",
      });
    }
  });

  it("非字符串输入按空值处理，不抛异常", () => {
    const result = parseShippingInput({
      name: null,
      phone: 13800138000,
      address: undefined,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.fieldErrors).toEqual({
        name: "请填写收货人姓名。",
        phone: "请填写手机号。",
        address: "请填写收货地址。",
      });
      expect(result.values).toEqual({ name: "", phone: "", address: "" });
    }
  });

  it("shippingSchema 可直接用于 safeParse", () => {
    expect(shippingSchema.safeParse(VALID_INPUT).success).toBe(true);
    expect(
      shippingSchema.safeParse({ ...VALID_INPUT, phone: "123" }).success,
    ).toBe(false);
  });
});

describe("结算退回购物车提示文案（M3-01）", () => {
  it("空购物车与不可购买提示映射正确", () => {
    expect(getCheckoutNoticeMessage("empty")).toBe(CHECKOUT_NOTICES.empty);
    expect(getCheckoutNoticeMessage("unavailable")).toBe(
      CHECKOUT_NOTICES.unavailable,
    );
  });

  it("未知值、非字符串与原型链键返回 null", () => {
    for (const invalid of [
      undefined,
      null,
      "",
      "unknown",
      ["empty"],
      "toString",
      "__proto__",
      "constructor",
    ]) {
      expect(getCheckoutNoticeMessage(invalid)).toBeNull();
    }
  });
});
