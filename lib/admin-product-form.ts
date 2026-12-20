import { z } from "zod";
import {
  PROCESS_METHODS,
  ROAST_LEVELS,
  type ProcessMethod,
  type RoastLevel,
} from "@/lib/constants";

export const PRODUCT_NAME_MIN = 2;
export const PRODUCT_NAME_MAX = 60;
export const PRODUCT_SLUG_MIN = 2;
export const PRODUCT_SLUG_MAX = 80;
export const PRODUCT_ORIGIN_MIN = 2;
export const PRODUCT_ORIGIN_MAX = 30;
export const PRODUCT_FLAVOR_TAGS_MAX = 8;
export const PRODUCT_FLAVOR_TAG_MAX_LENGTH = 20;
export const PRODUCT_WEIGHT_MIN = 1;
export const PRODUCT_WEIGHT_MAX = 5000;
export const PRODUCT_PRICE_MAX_CENTS = 9_999_999;
export const PRODUCT_STOCK_MAX = 99_999;
export const PRODUCT_DESCRIPTION_MIN = 5;
export const PRODUCT_DESCRIPTION_MAX = 500;
export const PRODUCT_IMAGE_URL_MAX = 500;

export const PRODUCT_SAVED_NOTICES = {
  created: "商品已创建。",
  updated: "商品已保存。",
  activated: "商品已上架。",
  deactivated: "商品已下架。",
  deleted: "商品已删除。",
} as const;

export type ProductSavedNoticeKey = keyof typeof PRODUCT_SAVED_NOTICES;

/** 只识别白名单内的保存提示键，非法值返回 null。 */
export function getProductSavedNotice(raw: unknown): string | null {
  if (typeof raw !== "string" || !Object.hasOwn(PRODUCT_SAVED_NOTICES, raw)) {
    return null;
  }
  return PRODUCT_SAVED_NOTICES[raw as ProductSavedNoticeKey];
}

const LOCAL_PRODUCT_IMAGE_PATTERN = /^\/images\/products\/[a-z0-9-]+\.webp$/;

export type ProductFormValues = {
  name: string;
  slug: string;
  origin: string;
  process: string;
  roast: string;
  flavorTags: string;
  weightGrams: string;
  priceYuan: string;
  stock: string;
  description: string;
  imageUrl: string;
  isActive: boolean;
  isFeatured: boolean;
};

export type ProductFormField =
  | "name"
  | "slug"
  | "origin"
  | "process"
  | "roast"
  | "flavorTags"
  | "weightGrams"
  | "priceYuan"
  | "stock"
  | "description"
  | "imageUrl";

export type ProductFormFieldErrors = Partial<
  Record<ProductFormField, string>
>;

export type ProductFormData = {
  name: string;
  slug: string;
  origin: string;
  process: ProcessMethod;
  roast: RoastLevel;
  flavorTags: string[];
  weightGrams: number;
  priceCents: number;
  stock: number;
  description: string;
  imageUrl: string;
  isActive: boolean;
  isFeatured: boolean;
};

export type ProductFormInput = {
  name: unknown;
  slug: unknown;
  origin: unknown;
  process: unknown;
  roast: unknown;
  flavorTags: unknown;
  weightGrams: unknown;
  priceYuan: unknown;
  stock: unknown;
  description: unknown;
  imageUrl: unknown;
  isActive: unknown;
  isFeatured: unknown;
};

export type ProductFormState =
  | { status: "idle" }
  | {
      status: "error";
      fieldErrors?: ProductFormFieldErrors;
      formError?: string;
      values: ProductFormValues;
    };

export type ProductValidationResult =
  | { ok: true; data: ProductFormData }
  | {
      ok: false;
      fieldErrors: ProductFormFieldErrors;
      values: ProductFormValues;
    };

/** 把“元”字符串精确转换为整数“分”；非法、<=0 或超过上限返回 null。 */
export function parseYuanToCents(raw: string): number | null {
  const value = raw.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) {
    return null;
  }
  const [yuanPart, fenPart = ""] = value.split(".");
  const yuan = Number(yuanPart);
  if (!Number.isSafeInteger(yuan)) {
    return null;
  }
  const fen = Number((fenPart + "00").slice(0, 2));
  const cents = yuan * 100 + fen;
  if (
    !Number.isSafeInteger(cents) ||
    cents <= 0 ||
    cents > PRODUCT_PRICE_MAX_CENTS
  ) {
    return null;
  }
  return cents;
}

/** 整数“分”转为后台表单显示用的“元”字符串（保留两位小数）。 */
export function formatCentsToYuan(cents: number): string {
  if (!Number.isSafeInteger(cents) || cents < 0) {
    throw new RangeError("金额必须是非负的安全整数（单位：分）");
  }
  const yuan = Math.floor(cents / 100);
  const fen = String(cents % 100).padStart(2, "0");
  return `${yuan}.${fen}`;
}

/** 风味标签：中英文逗号分隔，去空、去重，数量 1~8，单个 1~20 字符。 */
export function parseFlavorTags(
  raw: string,
): { ok: true; tags: string[] } | { ok: false; error: string } {
  const parts = raw
    .split(/[,，]/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  if (parts.length === 0) {
    return { ok: false, error: "请填写至少一个风味标签。" };
  }
  if (parts.length > PRODUCT_FLAVOR_TAGS_MAX) {
    return {
      ok: false,
      error: `风味标签最多 ${PRODUCT_FLAVOR_TAGS_MAX} 个。`,
    };
  }
  if (parts.some((part) => part.length > PRODUCT_FLAVOR_TAG_MAX_LENGTH)) {
    return {
      ok: false,
      error: `单个风味标签需为 1~${PRODUCT_FLAVOR_TAG_MAX_LENGTH} 个字符。`,
    };
  }

  return { ok: true, tags: Array.from(new Set(parts)) };
}

/** 主图只允许内置素材路径或 https 绝对地址。 */
export function isValidProductImageUrl(raw: string): boolean {
  const value = raw.trim();
  if (!value || value.length > PRODUCT_IMAGE_URL_MAX || /\s/.test(value)) {
    return false;
  }
  if (LOCAL_PRODUCT_IMAGE_PATTERN.test(value)) {
    return true;
  }
  if (!value.startsWith("https://")) {
    return false;
  }
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      url.hostname.length > 0 &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

export const adminProductFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "请填写商品名称。")
    .min(PRODUCT_NAME_MIN, "商品名称需为 2~60 个字符。")
    .max(PRODUCT_NAME_MAX, "商品名称需为 2~60 个字符。"),
  slug: z
    .string()
    .trim()
    .min(1, "请填写 slug。")
    .min(PRODUCT_SLUG_MIN, "slug 需为 2~80 个小写字母、数字或连字符。")
    .max(PRODUCT_SLUG_MAX, "slug 需为 2~80 个小写字母、数字或连字符。")
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "slug 只能包含小写字母、数字和连字符，且不能以连字符开头或结尾。",
    ),
  origin: z
    .string()
    .trim()
    .min(1, "请填写产区。")
    .min(PRODUCT_ORIGIN_MIN, "产区需为 2~30 个字符。")
    .max(PRODUCT_ORIGIN_MAX, "产区需为 2~30 个字符。"),
  process: z
    .string()
    .trim()
    .refine(
      (value) => PROCESS_METHODS.includes(value as ProcessMethod),
      "请选择有效的处理法。",
    ),
  roast: z
    .string()
    .trim()
    .refine(
      (value) => ROAST_LEVELS.includes(value as RoastLevel),
      "请选择有效的烘焙度。",
    ),
  flavorTags: z.string().trim().superRefine((value, ctx) => {
    const result = parseFlavorTags(value);
    if (!result.ok) {
      ctx.addIssue({ code: "custom", message: result.error });
    }
  }),
  weightGrams: z
    .string()
    .trim()
    .min(1, "请填写规格（克）。")
    .refine((value) => {
      if (!/^\d+$/.test(value)) return false;
      const grams = Number(value);
      return (
        grams >= PRODUCT_WEIGHT_MIN &&
        grams <= PRODUCT_WEIGHT_MAX &&
        Number.isSafeInteger(grams)
      );
    }, "规格需为 1~5000 的整数（克）。"),
  priceYuan: z
    .string()
    .trim()
    .min(1, "请填写价格。")
    .refine(
      (value) => parseYuanToCents(value) !== null,
      "价格需大于 0，最多两位小数，且不超过 99999.99 元。",
    ),
  stock: z
    .string()
    .trim()
    .min(1, "请填写库存。")
    .refine((value) => {
      if (!/^\d+$/.test(value)) return false;
      const stock = Number(value);
      return stock <= PRODUCT_STOCK_MAX && Number.isSafeInteger(stock);
    }, "库存需为 0~99999 的整数。"),
  description: z
    .string()
    .trim()
    .min(1, "请填写商品简介。")
    .min(PRODUCT_DESCRIPTION_MIN, "商品简介需为 5~500 个字符。")
    .max(PRODUCT_DESCRIPTION_MAX, "商品简介需为 5~500 个字符。"),
  imageUrl: z
    .string()
    .trim()
    .min(1, "请填写主图地址。")
    .max(
      PRODUCT_IMAGE_URL_MAX,
      "主图地址不能超过 500 个字符。",
    )
    .refine(
      (value) => isValidProductImageUrl(value),
      "主图需为内置素材路径或 https:// 图片地址。",
    ),
  isActive: z.boolean(),
  isFeatured: z.boolean(),
});

function toInputString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function toInputBoolean(value: unknown): boolean {
  return (
    value === true ||
    value === "true" ||
    value === "on" ||
    value === "1"
  );
}

export function readProductFormInput(formData: FormData): ProductFormInput {
  return {
    name: formData.get("name"),
    slug: formData.get("slug"),
    origin: formData.get("origin"),
    process: formData.get("process"),
    roast: formData.get("roast"),
    flavorTags: formData.get("flavorTags"),
    weightGrams: formData.get("weightGrams"),
    priceYuan: formData.get("priceYuan"),
    stock: formData.get("stock"),
    description: formData.get("description"),
    imageUrl: formData.get("imageUrl"),
    isActive: formData.get("isActive"),
    isFeatured: formData.get("isFeatured"),
  };
}

export function normalizeProductFormValues(
  input: ProductFormInput,
): ProductFormValues {
  return {
    name: toInputString(input.name).trim(),
    slug: toInputString(input.slug).trim(),
    origin: toInputString(input.origin).trim(),
    process: toInputString(input.process).trim(),
    roast: toInputString(input.roast).trim(),
    flavorTags: toInputString(input.flavorTags).trim(),
    weightGrams: toInputString(input.weightGrams).trim(),
    priceYuan: toInputString(input.priceYuan).trim(),
    stock: toInputString(input.stock).trim(),
    description: toInputString(input.description).trim(),
    imageUrl: toInputString(input.imageUrl).trim(),
    isActive: toInputBoolean(input.isActive),
    isFeatured: toInputBoolean(input.isFeatured),
  };
}

/** 从 FormData 读取并清洗表单值（即使鉴权失败也可安全回填）。 */
export function readProductFormValues(formData: FormData): ProductFormValues {
  return normalizeProductFormValues(readProductFormInput(formData));
}

/** 解析并校验后台商品表单；失败时返回字段级错误与已清洗的输入值。 */
export function parseAdminProductInput(
  input: ProductFormInput,
): ProductValidationResult {
  const values = normalizeProductFormValues(input);

  const parsed = adminProductFormSchema.safeParse(values);

  if (!parsed.success) {
    const fieldErrors: ProductFormFieldErrors = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (
        typeof field === "string" &&
        field in values &&
        field !== "isActive" &&
        field !== "isFeatured" &&
        !fieldErrors[field as ProductFormField]
      ) {
        fieldErrors[field as ProductFormField] = issue.message;
      }
    }
    return { ok: false, fieldErrors, values };
  }

  const tags = parseFlavorTags(values.flavorTags);
  const priceCents = parseYuanToCents(values.priceYuan);

  if (!tags.ok || priceCents === null) {
    return {
      ok: false,
      fieldErrors: {
        ...(tags.ok ? {} : { flavorTags: tags.error }),
        ...(priceCents === null
          ? { priceYuan: "价格需大于 0，最多两位小数，且不超过 99999.99 元。" }
          : {}),
      },
      values,
    };
  }

  return {
    ok: true,
    data: {
      name: values.name,
      slug: values.slug,
      origin: values.origin,
      process: values.process as ProcessMethod,
      roast: values.roast as RoastLevel,
      flavorTags: tags.tags,
      weightGrams: Number.parseInt(values.weightGrams, 10),
      priceCents,
      stock: Number.parseInt(values.stock, 10),
      description: values.description,
      imageUrl: values.imageUrl,
      isActive: values.isActive,
      isFeatured: values.isFeatured,
    },
  };
}

export function getDefaultProductFormValues(): ProductFormValues {
  return {
    name: "",
    slug: "",
    origin: "",
    process: "WASHED",
    roast: "LIGHT",
    flavorTags: "",
    weightGrams: "200",
    priceYuan: "",
    stock: "0",
    description: "",
    imageUrl: "",
    isActive: true,
    isFeatured: false,
  };
}

export type ProductFormSource = {
  name: string;
  slug: string;
  origin: string;
  process: string;
  roast: string;
  flavorTags: string[];
  weightGrams: number;
  priceCents: number;
  stock: number;
  description: string;
  imageUrl: string;
  isActive: boolean;
  isFeatured: boolean;
};

export function productToFormValues(
  product: ProductFormSource,
): ProductFormValues {
  return {
    name: product.name,
    slug: product.slug,
    origin: product.origin,
    process: product.process,
    roast: product.roast,
    flavorTags: product.flavorTags.join(", "),
    weightGrams: String(product.weightGrams),
    priceYuan: formatCentsToYuan(product.priceCents),
    stock: String(product.stock),
    description: product.description,
    imageUrl: product.imageUrl,
    isActive: product.isActive,
    isFeatured: product.isFeatured,
  };
}
