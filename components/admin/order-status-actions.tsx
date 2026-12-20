"use client";

import { useActionState, useState } from "react";
import {
  advanceOrderStatusAction,
  cancelOrderAction,
} from "@/app/admin/orders/actions";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { AdminOrderStatusActionState } from "@/lib/admin-orders";
import type { AdvanceableOrderStatus } from "@/lib/orders";

const initialState: AdminOrderStatusActionState = { status: "idle" };

async function runAdvance(
  prevState: AdminOrderStatusActionState,
  formData: FormData,
): Promise<AdminOrderStatusActionState> {
  const result = await advanceOrderStatusAction(prevState, formData);
  return result ?? prevState;
}

async function runCancel(
  prevState: AdminOrderStatusActionState,
  formData: FormData,
): Promise<AdminOrderStatusActionState> {
  const result = await cancelOrderAction(prevState, formData);
  return result ?? prevState;
}

function AdvanceOrderDialog({
  orderId,
  orderNo,
  nextStatus,
  onClose,
}: {
  orderId: string;
  orderNo: string;
  nextStatus: AdvanceableOrderStatus;
  onClose: () => void;
}) {
  const [state, formAction, isPending] = useActionState(
    runAdvance,
    initialState,
  );
  const isShipping = nextStatus === "SHIPPED";

  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open && !isPending) {
          onClose();
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {isShipping ? "确认发货？" : "确认完成？"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {isShipping
              ? `确认将订单 ${orderNo} 标记为已发货？标记后顾客端“我的订单”会同步显示“已发货”；订单状态只能向前推进，不能回退。`
              : `确认将订单 ${orderNo} 标记为已完成？完成后订单进入终态，不能再变更状态。`}
          </AlertDialogDescription>
        </AlertDialogHeader>

        {state.status === "error" ? (
          <p
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {state.message}
          </p>
        ) : null}

        <AlertDialogFooter>
          <AlertDialogCancel type="button" disabled={isPending}>
            取消
          </AlertDialogCancel>
          <form action={formAction}>
            <input type="hidden" name="orderId" value={orderId} />
            <input type="hidden" name="nextStatus" value={nextStatus} />
            <Button type="submit" disabled={isPending}>
              {isPending
                ? "处理中…"
                : isShipping
                  ? "确认发货"
                  : "确认完成"}
            </Button>
          </form>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function CancelOrderDialog({
  orderId,
  orderNo,
  onClose,
}: {
  orderId: string;
  orderNo: string;
  onClose: () => void;
}) {
  const [state, formAction, isPending] = useActionState(
    runCancel,
    initialState,
  );

  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open && !isPending) {
          onClose();
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>确认取消订单？</AlertDialogTitle>
          <AlertDialogDescription>
            确认取消订单 {orderNo}？取消后订单状态变为“已取消”，并按订单商品数量回补库存；该操作不可撤销，只有待发货订单可以取消。
          </AlertDialogDescription>
        </AlertDialogHeader>

        {state.status === "error" ? (
          <p
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {state.message}
          </p>
        ) : null}

        <AlertDialogFooter>
          <AlertDialogCancel type="button" disabled={isPending}>
            取消
          </AlertDialogCancel>
          <form action={formAction}>
            <input type="hidden" name="orderId" value={orderId} />
            <Button type="submit" variant="destructive" disabled={isPending}>
              {isPending ? "取消中…" : "确认取消"}
            </Button>
          </form>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function OrderStatusActions({
  orderId,
  orderNo,
  nextStatus,
  canCancel,
}: {
  orderId: string;
  orderNo: string;
  nextStatus: AdvanceableOrderStatus | null;
  canCancel: boolean;
}) {
  const [dialog, setDialog] = useState<"advance" | "cancel" | null>(null);

  if (!nextStatus && !canCancel) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {nextStatus ? (
        <Button
          type="button"
          size="lg"
          className="h-11 sm:h-9"
          onClick={() => setDialog("advance")}
        >
          {nextStatus === "SHIPPED" ? "标记为已发货" : "标记为已完成"}
        </Button>
      ) : null}
      {canCancel ? (
        <Button
          type="button"
          size="lg"
          variant="destructive"
          className="h-11 sm:h-9"
          onClick={() => setDialog("cancel")}
        >
          取消订单
        </Button>
      ) : null}

      {dialog === "advance" && nextStatus ? (
        <AdvanceOrderDialog
          orderId={orderId}
          orderNo={orderNo}
          nextStatus={nextStatus}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog === "cancel" ? (
        <CancelOrderDialog
          orderId={orderId}
          orderNo={orderNo}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </div>
  );
}
