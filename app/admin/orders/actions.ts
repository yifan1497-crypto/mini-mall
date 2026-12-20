"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { AdminOrderStatusActionState } from "@/lib/admin-orders";
import { requireAdminAction } from "@/lib/auth-guards";
import {
  advanceOrderStatusFromAdmin,
  cancelOrderFromAdmin,
} from "@/lib/order-operations";

const FORBIDDEN_MESSAGE = "无权限执行该操作。";

function readFormString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function revalidateOrderPaths(orderId: string) {
  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath("/orders");
  revalidatePath(`/orders/${orderId}`);
  revalidatePath(`/orders/${orderId}/success`);
}

/**
 * 推进订单状态（M5-06）：待发货 → 已发货 → 已完成。
 * 第一行校验管理员会话；当前状态由服务端读取并通过条件更新约束，
 * 不信任前端传入的状态、角色或用户字段。
 */
export async function advanceOrderStatusAction(
  _prevState: AdminOrderStatusActionState,
  formData: FormData,
): Promise<AdminOrderStatusActionState> {
  const guard = await requireAdminAction();

  if (!guard.ok) {
    return { status: "error", message: FORBIDDEN_MESSAGE };
  }

  const orderId = readFormString(formData, "orderId").trim();
  const nextStatus = readFormString(formData, "nextStatus").trim();

  if (!orderId) {
    return { status: "error", message: "订单不存在。" };
  }

  if (nextStatus !== "SHIPPED" && nextStatus !== "COMPLETED") {
    return { status: "error", message: "不支持的订单状态操作。" };
  }

  const result = await advanceOrderStatusFromAdmin(orderId, nextStatus);

  if (!result.ok) {
    return { status: "error", message: result.formError };
  }

  revalidateOrderPaths(orderId);

  redirect(
    `/admin/orders/${orderId}?saved=${nextStatus === "SHIPPED" ? "shipped" : "completed"}`,
  );
}

/**
 * 取消待发货订单并回补库存（M5-07）。
 * 第一行校验管理员会话；状态变更与库存回补在数据层同一事务中完成，
 * 不信任前端传入的状态、库存或角色字段。
 */
export async function cancelOrderAction(
  _prevState: AdminOrderStatusActionState,
  formData: FormData,
): Promise<AdminOrderStatusActionState> {
  const guard = await requireAdminAction();

  if (!guard.ok) {
    return { status: "error", message: FORBIDDEN_MESSAGE };
  }

  const orderId = readFormString(formData, "orderId").trim();

  if (!orderId) {
    return { status: "error", message: "订单不存在。" };
  }

  const result = await cancelOrderFromAdmin(orderId);

  if (!result.ok) {
    return { status: "error", message: result.formError };
  }

  revalidateOrderPaths(orderId);
  // 取消会回补商品库存，刷新商城商品列表/详情与购物车可用性展示。
  revalidatePath("/", "layout");

  redirect(`/admin/orders/${orderId}?saved=cancelled`);
}
