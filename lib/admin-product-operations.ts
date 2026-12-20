import type {
  ProductFormData,
  ProductFormFieldErrors,
  ProductFormSource,
} from "@/lib/admin-product-form";
import { prisma } from "@/lib/db";

export type ProductWriteResult =
  | {
      ok: true;
      product: { id: string; slug: string; previousSlug?: string };
    }
  | {
      ok: false;
      fieldErrors?: ProductFormFieldErrors;
      formError: string;
    };

function errorCode(error: unknown): unknown {
  return (error as { code?: unknown }).code;
}

/**
 * 创建商品（调用方必须已完成管理员权限校验与输入校验）。
 * slug 唯一冲突转换为字段级错误，不覆盖已有商品。
 */
export async function createProductFromForm(
  data: ProductFormData,
): Promise<ProductWriteResult> {
  try {
    const product = await prisma.product.create({
      data,
      select: { id: true, slug: true },
    });
    return { ok: true, product };
  } catch (error) {
    if (errorCode(error) === "P2002") {
      return {
        ok: false,
        fieldErrors: { slug: "该 slug 已被占用，请更换。" },
        formError: "保存失败，请修正后重试。",
      };
    }
    throw error;
  }
}

/**
 * 更新商品（调用方必须已完成管理员权限校验与输入校验）。
 * 只更新 Product 表；历史订单使用 OrderItem 快照，不受影响。
 */
export async function updateProductFromForm(
  id: string,
  data: ProductFormData,
): Promise<ProductWriteResult> {
  if (!id) {
    return { ok: false, formError: "商品不存在或已被删除。" };
  }

  try {
    const existing = await prisma.product.findUnique({
      where: { id },
      select: { slug: true },
    });
    if (!existing) {
      return { ok: false, formError: "商品不存在或已被删除。" };
    }
    const product = await prisma.product.update({
      where: { id },
      data,
      select: { id: true, slug: true },
    });
    return {
      ok: true,
      product: { ...product, previousSlug: existing.slug },
    };
  } catch (error) {
    const code = errorCode(error);
    if (code === "P2002") {
      return {
        ok: false,
        fieldErrors: { slug: "该 slug 已被占用，请更换。" },
        formError: "保存失败，请修正后重试。",
      };
    }
    if (code === "P2025") {
      return { ok: false, formError: "商品不存在或已被删除。" };
    }
    throw error;
  }
}

export type ProductStatusWriteResult =
  | {
      ok: true;
      product: { id: string; slug: string; isActive: boolean };
    }
  | { ok: false; formError: string };

/**
 * 上架 / 下架商品（调用方必须已完成管理员权限校验）。
 * 只更新 Product.isActive；历史订单使用快照，不受影响。
 */
export async function setProductActiveFromAdmin(
  id: string,
  isActive: boolean,
): Promise<ProductStatusWriteResult> {
  if (!id) {
    return { ok: false, formError: "商品不存在或已被删除。" };
  }

  try {
    const product = await prisma.product.update({
      where: { id },
      data: { isActive },
      select: { id: true, slug: true, isActive: true },
    });
    return { ok: true, product };
  } catch (error) {
    if (errorCode(error) === "P2025") {
      return { ok: false, formError: "商品不存在或已被删除。" };
    }
    throw error;
  }
}

export type ProductDeleteResult =
  | { ok: true; product: { id: string; slug: string } }
  | { ok: false; formError: string };

const HISTORY_ORDER_DELETE_MESSAGE =
  "该商品存在历史订单，不能删除，请改为下架。";

/**
 * 删除商品（调用方必须已完成管理员权限校验）。
 * 有历史订单的商品只能下架，禁止物理删除；
 * 先检查 OrderItem，再由数据库外键 onDelete: Restrict 兜底并发下单场景。
 * 无订单商品删除时，购物车项由 CartItem 外键级联清理。
 */
export async function deleteProductFromAdmin(
  id: string,
): Promise<ProductDeleteResult> {
  if (!id) {
    return { ok: false, formError: "商品不存在或已被删除。" };
  }

  const existing = await prisma.product.findUnique({
    where: { id },
    select: { slug: true },
  });
  if (!existing) {
    return { ok: false, formError: "商品不存在或已被删除。" };
  }

  const orderItemCount = await prisma.orderItem.count({
    where: { productId: id },
  });
  if (orderItemCount > 0) {
    return { ok: false, formError: HISTORY_ORDER_DELETE_MESSAGE };
  }

  try {
    await prisma.product.delete({ where: { id } });
    return { ok: true, product: { id, slug: existing.slug } };
  } catch (error) {
    const code = errorCode(error);
    if (code === "P2003" || code === "P2014") {
      return { ok: false, formError: HISTORY_ORDER_DELETE_MESSAGE };
    }
    if (code === "P2025") {
      return { ok: false, formError: "商品不存在或已被删除。" };
    }
    throw error;
  }
}

export async function getProductForAdminEdit(
  id: string,
): Promise<ProductFormSource | null> {
  return prisma.product.findUnique({
    where: { id },
    select: {
      name: true,
      slug: true,
      origin: true,
      process: true,
      roast: true,
      flavorTags: true,
      weightGrams: true,
      priceCents: true,
      stock: true,
      description: true,
      imageUrl: true,
      isActive: true,
      isFeatured: true,
    },
  });
}
