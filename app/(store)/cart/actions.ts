"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth-guards";
import {
  parseCartQuantity,
  type AddToCartState,
  type CartItemActionState,
} from "@/lib/cart";
import {
  addProductToCart,
  clearCart,
  removeCartItem,
  updateCartItemQuantity,
  type CartFailureReason,
} from "@/lib/cart-operations";
import { buildLoginRedirect } from "@/lib/redirect";

function readFormString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function revalidateCartPaths(): void {
  revalidatePath("/cart");
  // 头部购物车角标位于 layout，一并刷新。
  revalidatePath("/", "layout");
}

function getAddErrorMessage(reason: CartFailureReason): string {
  switch (reason) {
    case "INVALID_QUANTITY":
      return "数量需为 1~99 的整数。";
    case "PRODUCT_NOT_FOUND":
      return "商品不存在或已下架。";
    case "PRODUCT_INACTIVE":
      return "商品已下架，无法加入购物车。";
    case "SOLD_OUT":
      return "商品已售罄，无法加入购物车。";
    default:
      return "加入购物车失败，请稍后重试。";
  }
}

function getItemErrorMessage(reason: CartFailureReason): string {
  switch (reason) {
    case "INVALID_QUANTITY":
      return "数量需为 1~99 的整数。";
    case "ITEM_NOT_FOUND":
      return "购物车商品不存在。";
    case "ITEM_INACTIVE":
      return "商品已下架，仅可删除。";
    case "ITEM_SOLD_OUT":
      return "商品已售罄，请删除该商品。";
    case "PRODUCT_NOT_FOUND":
    case "PRODUCT_INACTIVE":
    case "SOLD_OUT":
      return "商品当前不可购买。";
    default:
      return "操作失败，请稍后重试。";
  }
}

export async function addToCartAction(
  _prevState: AddToCartState,
  formData: FormData,
): Promise<AddToCartState> {
  const session = await getSession();

  if (!session) {
    // 未登录先引导登录，登录后回到原商品页，不自动加购。
    const redirectSlug = readFormString(formData, "slug").trim();
    redirect(
      buildLoginRedirect(
        redirectSlug
          ? `/products/${encodeURIComponent(redirectSlug)}`
          : "/products",
      ),
    );
  }

  const slug = readFormString(formData, "slug").trim();

  const quantity = parseCartQuantity(readFormString(formData, "quantity"));

  if (quantity === null) {
    return { status: "error", message: "数量需为 1~99 的整数。" };
  }

  if (!slug) {
    return { status: "error", message: "商品不存在或已下架。" };
  }

  const result = await addProductToCart({
    userId: session.user.id,
    slug,
    quantity,
  });

  if (!result.ok) {
    return { status: "error", message: getAddErrorMessage(result.reason) };
  }

  revalidateCartPaths();

  return {
    status: "success",
    quantity: result.quantity,
    adjusted: result.adjusted,
    message: result.adjusted
      ? `已按库存上限调整，当前数量 ${result.quantity} 件。`
      : `已加入购物车，当前数量 ${result.quantity} 件。`,
  };
}

export async function updateCartItemAction(
  _prevState: CartItemActionState,
  formData: FormData,
): Promise<CartItemActionState> {
  const session = await getSession();

  if (!session) {
    redirect(buildLoginRedirect("/cart"));
  }

  const itemId = readFormString(formData, "itemId").trim();
  const quantity = parseCartQuantity(readFormString(formData, "quantity"));

  if (!itemId) {
    return { status: "error", message: "购物车商品不存在。" };
  }

  if (quantity === null) {
    return { status: "error", message: "数量需为 1~99 的整数。" };
  }

  const result = await updateCartItemQuantity({
    userId: session.user.id,
    itemId,
    quantity,
  });

  if (!result.ok) {
    return { status: "error", message: getItemErrorMessage(result.reason) };
  }

  revalidateCartPaths();

  return {
    status: "success",
    quantity: result.quantity,
    adjusted: result.adjusted,
    message: result.adjusted
      ? `已按库存上限调整，当前数量 ${result.quantity} 件。`
      : `数量已更新为 ${result.quantity} 件。`,
  };
}

export async function removeCartItemAction(
  _prevState: CartItemActionState,
  formData: FormData,
): Promise<CartItemActionState> {
  const session = await getSession();

  if (!session) {
    redirect(buildLoginRedirect("/cart"));
  }

  const itemId = readFormString(formData, "itemId").trim();
  const result = await removeCartItem({
    userId: session.user.id,
    itemId,
  });

  if (!result.ok) {
    return { status: "error", message: "购物车商品不存在。" };
  }

  revalidateCartPaths();

  return { status: "success", message: "已从购物车移除。" };
}

export async function clearCartAction(): Promise<void> {
  const session = await getSession();

  if (!session) {
    redirect(buildLoginRedirect("/cart"));
  }

  await clearCart(session.user.id);
  revalidateCartPaths();
}
