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
