import { z } from "zod";

export const SHIPPING_NAME_MIN = 2;
export const SHIPPING_NAME_MAX = 30;
export const SHIPPING_PHONE_LENGTH = 11;
export const SHIPPING_ADDRESS_MIN = 5;
export const SHIPPING_ADDRESS_MAX = 200;

export type ShippingField = "name" | "phone" | "address";

export type ShippingValues = {
  name: string;
  phone: string;
  address: string;
};

export type ShippingFieldErrors = Partial<Record<ShippingField, string>>;

export type CheckoutFormState =
  | { status: "idle" }
  | {
      status: "error";
      fieldErrors?: ShippingFieldErrors;
      formError?: string;
      values?: Partial<ShippingValues>;
    }
  | {
      /** 收货信息已通过服务端校验，等待用户在模拟支付确认框中确认。 */
      status: "ready";
      values: ShippingValues;
    };

export type ConfirmPaymentState =
  | { status: "idle" }
  | { status: "error"; message: string };

/**
 * 收货信息校验（PRD §6.6）：
 * - 姓名 2~30 个字符；
 * - 手机号 11 位数字（中国大陆手机号格式，见 PRD 附录）；
 * - 地址 5~200 个字符，单一文本字段。
 * 所有字段先 trim 再校验；错误信息定位到具体字段。
 */
export const shippingSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "请填写收货人姓名。")
    .min(SHIPPING_NAME_MIN, "姓名需为 2~30 个字符。")
    .max(SHIPPING_NAME_MAX, "姓名需为 2~30 个字符。"),
  phone: z
    .string()
    .trim()
    .min(1, "请填写手机号。")
    .regex(/^\d{11}$/, "手机号需为 11 位数字。"),
  address: z
    .string()
    .trim()
    .min(1, "请填写收货地址。")
    .min(SHIPPING_ADDRESS_MIN, "地址需为 5~200 个字符。")
    .max(SHIPPING_ADDRESS_MAX, "地址需为 5~200 个字符。"),
});

function toInputString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export type ShippingValidationResult =
  | { ok: true; data: ShippingValues }
  | { ok: false; fieldErrors: ShippingFieldErrors; values: ShippingValues };

/** 解析并校验结算表单输入；失败时同时返回已清洗的输入值用于回填。 */
export function parseShippingInput(input: {
  name: unknown;
  phone: unknown;
  address: unknown;
}): ShippingValidationResult {
  const values: ShippingValues = {
    name: toInputString(input.name).trim(),
    phone: toInputString(input.phone).trim(),
    address: toInputString(input.address).trim(),
  };

  const parsed = shippingSchema.safeParse(values);

  if (parsed.success) {
    return { ok: true, data: parsed.data };
  }

  const fieldErrors: ShippingFieldErrors = {};

  for (const issue of parsed.error.issues) {
    const field = issue.path[0];
    if (field === "name" || field === "phone" || field === "address") {
      if (!fieldErrors[field]) {
        fieldErrors[field] = issue.message;
      }
    }
  }

  return { ok: false, fieldErrors, values };
}

export const CHECKOUT_NOTICES = {
  empty: "购物车为空，无法进入结算。请先挑选商品。",
  unavailable:
    "无法进入结算：购物车中有商品库存不足、售罄或已下架，请调整数量或删除后再结算。",
} as const;

export type CheckoutNotice = keyof typeof CHECKOUT_NOTICES;

/** 把 /cart?notice=... 的查询值映射为提示文案，未知或非法值返回 null。 */
export function getCheckoutNoticeMessage(raw: unknown): string | null {
  if (typeof raw !== "string" || !Object.hasOwn(CHECKOUT_NOTICES, raw)) {
    return null;
  }
  return CHECKOUT_NOTICES[raw as CheckoutNotice];
}
