"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  parseAdminProductInput,
  readProductFormInput,
  readProductFormValues,
  type ProductFormState,
} from "@/lib/admin-product-form";
import {
  createProductFromForm,
  deleteProductFromAdmin,
  setProductActiveFromAdmin,
  updateProductFromForm,
} from "@/lib/admin-product-operations";
import type { AdminProductRowActionState } from "@/lib/admin-products";
import { requireAdminAction } from "@/lib/auth-guards";

const FORBIDDEN_MESSAGE = "无权限执行该操作。";

function readFormString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function revalidateProductPaths(slugs: string[]) {
  revalidatePath("/", "layout");
  revalidatePath("/products");
  for (const slug of new Set(slugs)) {
    if (slug) {
      revalidatePath(`/products/${slug}`);
    }
  }
  revalidatePath("/cart");
  revalidatePath("/checkout");
  revalidatePath("/admin/products");
}

/**
 * 新增商品（M5-03）。
 * 第一行校验管理员会话；只信任服务端会话角色，不读取前端传入的角色/用户字段。
 */
export async function createProductAction(
  _prevState: ProductFormState,
  formData: FormData,
): Promise<ProductFormState> {
  const values = readProductFormValues(formData);
  const guard = await requireAdminAction();

  if (!guard.ok) {
    return { status: "error", formError: FORBIDDEN_MESSAGE, values };
  }

  const validation = parseAdminProductInput(readProductFormInput(formData));

  if (!validation.ok) {
    return {
      status: "error",
      fieldErrors: validation.fieldErrors,
      values: validation.values,
    };
  }

  const result = await createProductFromForm(validation.data);

  if (!result.ok) {
    return {
      status: "error",
      fieldErrors: result.fieldErrors,
      formError: result.formError,
      values,
    };
  }

  revalidateProductPaths([result.product.slug]);
  redirect("/admin/products?saved=created");
}

/**
 * 编辑商品（M5-03）。
 * 第一行校验管理员会话；更新只写 Product 表，不改历史订单快照。
 */
export async function updateProductAction(
  _prevState: ProductFormState,
  formData: FormData,
): Promise<ProductFormState> {
  const values = readProductFormValues(formData);
  const guard = await requireAdminAction();

  if (!guard.ok) {
    return { status: "error", formError: FORBIDDEN_MESSAGE, values };
  }

  const id = readFormString(formData, "id").trim();

  if (!id) {
    return { status: "error", formError: "商品不存在或已被删除。", values };
  }

  const validation = parseAdminProductInput(readProductFormInput(formData));

  if (!validation.ok) {
    return {
      status: "error",
      fieldErrors: validation.fieldErrors,
      values: validation.values,
    };
  }

  const result = await updateProductFromForm(id, validation.data);

  if (!result.ok) {
    return {
      status: "error",
      fieldErrors: result.fieldErrors,
      formError: result.formError,
      values,
    };
  }

  revalidateProductPaths([
    result.product.slug,
    ...(result.product.previousSlug ? [result.product.previousSlug] : []),
  ]);
  revalidatePath(`/admin/products/${id}/edit`);
  redirect("/admin/products?saved=updated");
}

/**
 * 上架 / 下架商品（M5-04）。
 * 第一行校验管理员会话；只更新 isActive，不改历史订单快照。
 */
export async function toggleProductActiveAction(
  _prevState: AdminProductRowActionState,
  formData: FormData,
): Promise<AdminProductRowActionState> {
  const guard = await requireAdminAction();

  if (!guard.ok) {
    return { status: "error", message: FORBIDDEN_MESSAGE };
  }

  const id = readFormString(formData, "id").trim();
  const activeRaw = readFormString(formData, "isActive").trim();

  if (activeRaw !== "true" && activeRaw !== "false") {
    return { status: "error", message: "操作参数无效，请刷新页面后重试。" };
  }

  const nextActive = activeRaw === "true";

  if (!id) {
    return { status: "error", message: "商品不存在或已被删除。" };
  }

  const result = await setProductActiveFromAdmin(id, nextActive);

  if (!result.ok) {
    return { status: "error", message: result.formError };
  }

  revalidateProductPaths([result.product.slug]);
  redirect(
    `/admin/products?saved=${nextActive ? "activated" : "deactivated"}`,
  );
}

/**
 * 删除商品（M5-04）。
 * 第一行校验管理员会话；有历史订单只能下架，无订单才允许物理删除。
 */
export async function deleteProductAction(
  _prevState: AdminProductRowActionState,
  formData: FormData,
): Promise<AdminProductRowActionState> {
  const guard = await requireAdminAction();

  if (!guard.ok) {
    return { status: "error", message: FORBIDDEN_MESSAGE };
  }

  const id = readFormString(formData, "id").trim();

  if (!id) {
    return { status: "error", message: "商品不存在或已被删除。" };
  }

  const result = await deleteProductFromAdmin(id);

  if (!result.ok) {
    return { status: "error", message: result.formError };
  }

  revalidateProductPaths([result.product.slug]);
  redirect("/admin/products?saved=deleted");
}
