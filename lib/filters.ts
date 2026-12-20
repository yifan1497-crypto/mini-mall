import { ROAST_LEVELS, type RoastLevel } from "@/lib/constants";

export const KEYWORD_MAX_LENGTH = 50;

export const PRICE_RANGES = ["LOW", "MID", "HIGH"] as const;
export type PriceRange = (typeof PRICE_RANGES)[number];

export const PRICE_RANGE_LABELS: Record<PriceRange, string> = {
  LOW: "60 元以下",
  MID: "60~99 元",
  HIGH: "≥100 元",
};

export type ProductFilters = {
  q: string;
  roasts: RoastLevel[];
  origins: string[];
  price: PriceRange | null;
};

export type ProductSearchParams = Record<
  string,
  string | string[] | undefined
>;

type FilterableProduct = {
  name: string;
  origin: string;
  roast: RoastLevel;
  flavorTags: string[];
  priceCents: number;
};

function firstValue(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }
  return value ?? "";
}

function listValues(value: string | string[] | undefined): string[] {
  if (value === undefined) {
    return [];
  }
  const values = Array.isArray(value) ? value : [value];
  return values.map((item) => item.trim());
}

/** 从当前上架商品派生去重、按中文排序的产区选项。 */
export function collectOriginOptions(
  products: ReadonlyArray<{ origin: string }>,
): string[] {
  const origins = new Set<string>();
  for (const product of products) {
    const origin = product.origin.trim();
    if (origin.length > 0) {
      origins.add(origin);
    }
  }
  return Array.from(origins).sort((a, b) => a.localeCompare(b, "zh-CN"));
}

/**
 * 解析并归一化 URL 查询参数：
 * - 关键词去首尾空格，按 Unicode 码点截断到 50 字符，去掉截断后的尾部空格；
 * - 烘焙度 / 产区多选，忽略未知值并去重；
 * - 产区选项由调用方从当前上架商品派生；
 * - 价格单选，非法值视为未选择。
 */
export function parseProductFilters(
  searchParams: ProductSearchParams,
  originOptions: readonly string[],
): ProductFilters {
  const q = Array.from(firstValue(searchParams.q).trim())
    .slice(0, KEYWORD_MAX_LENGTH)
    .join("")
    .trimEnd();

  const rawRoasts = listValues(searchParams.roast);
  const roasts = ROAST_LEVELS.filter((level) => rawRoasts.includes(level));

  const rawOrigins = listValues(searchParams.origin);
  const origins = originOptions.filter((origin) => rawOrigins.includes(origin));

  const rawPrice = firstValue(searchParams.price).trim();
  const price = PRICE_RANGES.includes(rawPrice as PriceRange)
    ? (rawPrice as PriceRange)
    : null;

  return { q, roasts, origins, price };
}

export function hasActiveFilters(filters: ProductFilters): boolean {
  return (
    filters.q.length > 0 ||
    filters.roasts.length > 0 ||
    filters.origins.length > 0 ||
    filters.price !== null
  );
}

export function matchesPriceRange(
  priceCents: number,
  range: PriceRange,
): boolean {
  if (range === "LOW") {
    return priceCents < 6000;
  }
  if (range === "MID") {
    return priceCents >= 6000 && priceCents < 10000;
  }
  return priceCents >= 10000;
}

/** 关键词匹配名称、产区、风味标签，忽略大小写与首尾空格。 */
export function matchesKeyword(
  product: Pick<FilterableProduct, "name" | "origin" | "flavorTags">,
  keyword: string,
): boolean {
  const needle = keyword.trim().toLowerCase();
  if (needle.length === 0) {
    return true;
  }

  return (
    product.name.toLowerCase().includes(needle) ||
    product.origin.toLowerCase().includes(needle) ||
    product.flavorTags.some((tag) => tag.toLowerCase().includes(needle))
  );
}

/**
 * 组合筛选：同组为“或”，跨组（及关键词）为“且”。
 */
export function filterProducts<T extends FilterableProduct>(
  products: T[],
  filters: ProductFilters,
): T[] {
  return products.filter((product) => {
    if (!matchesKeyword(product, filters.q)) {
      return false;
    }
    if (
      filters.roasts.length > 0 &&
      !filters.roasts.includes(product.roast)
    ) {
      return false;
    }
    if (
      filters.origins.length > 0 &&
      !filters.origins.includes(product.origin)
    ) {
      return false;
    }
    if (
      filters.price !== null &&
      !matchesPriceRange(product.priceCents, filters.price)
    ) {
      return false;
    }
    return true;
  });
}
