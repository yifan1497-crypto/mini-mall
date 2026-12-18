"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth-guards";
import { getCartForUser, type CartItemWithProduct } from "@/lib/cart-operations";
import {
  parseShippingInput,
  type CheckoutFormState,
  type ConfirmPaymentState,
} from "@/lib/checkout-validation";
import { createOrderFromCart } from "@/lib/order-operations";
import { isValidIdempotencyKey } from "@/lib/orders";
import { buildLoginRedirect } from "@/lib/redirect";

function readFormString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function getCartBlockMessage(items: CartItemWithProduct[]): string | null {
  if (items.length === 0) {
    return "购物车为空，无法结算。请先挑选商品。";
  }
  if (items.some((item) => item.availability !== "AVAILABLE")) {
    return "购物车中有商品库存不足、售罄或已下架，请返回购物车调整后再结算。";
  }
  return null;
}

/**
 * 结算页收货信息的服务端校验（M3-01）。
 * 只校验登录、字段与购物车状态并返回 ready 状态，不创建订单。
 */
export async function validateShippingAction(
  _prevState: CheckoutFormState,
  formData: FormData,
): Promise<CheckoutFormState> {
  const session = await getSession();

  if (!session) {
    redirect(buildLoginRedirect("/checkout"));
  }

  const validation = parseShippingInput({
    name: readFormString(formData, "name"),
    phone: readFormString(formData, "phone"),
    address: readFormString(formData, "address"),
  });

  if (!validation.ok) {
    return {
      status: "error",
      fieldErrors: validation.fieldErrors,
      values: validation.values,
    };
  }

  const items = await getCartForUser(session.user.id);
  const cartError = getCartBlockMessage(items);

  if (cartError) {
    return {
      status: "error",
      formError: cartError,
      values: validation.data,
    };
  }

  return { status: "ready", values: validation.data };
}

const GENERIC_PAYMENT_ERROR = "支付请求无效，请刷新结算页后重试。";

/**
 * 模拟支付确认（M3-02 / M3-03）。
 * 只在用户点击“确认支付”后调用；取消不会触发本 Action。
 * 通过幂等键 + 单事务创建订单、扣减库存、写入快照并清空购物车；
 * 库存不足/下架时返回购物车并标出问题商品（不产生部分订单）。
 */
export async function confirmMockPaymentAction(
  _prevState: ConfirmPaymentState,
  formData: FormData,
): Promise<ConfirmPaymentState> {
  const session = await getSession();

  if (!session) {
    redirect(buildLoginRedirect("/checkout"));
  }

  const validation = parseShippingInput({
    name: readFormString(formData, "name"),
    phone: readFormString(formData, "phone"),
    address: readFormString(formData, "address"),
  });

  if (!validation.ok) {
    return {
      status: "error",
      message: "收货信息无效，请关闭确认框并修改后重试。",
    };
  }

  const idempotencyKey = readFormString(formData, "idempotencyKey");
  if (!isValidIdempotencyKey(idempotencyKey)) {
    return { status: "error", message: GENERIC_PAYMENT_ERROR };
  }

  const result = await createOrderFromCart({
    userId: session.user.id,
    recipientName: validation.data.name,
    recipientPhone: validation.data.phone,
    address: validation.data.address,
    idempotencyKey,
  });

  if (!result.ok) {
    if (result.reason === "EMPTY_CART") {
      revalidatePath("/cart");
      redirect("/cart?notice=empty");
    }
    if (result.reason === "ITEM_UNAVAILABLE") {
      revalidatePath("/cart");
      redirect("/cart?notice=unavailable");
    }
    return { status: "error", message: GENERIC_PAYMENT_ERROR };
  }

  // 下单成功：刷新购物车与布局角标（购物车已清空），跳转只读下单成功页。
  revalidatePath("/cart");
  revalidatePath("/", "layout");
  redirect(`/orders/${result.order.id}/success`);
}
