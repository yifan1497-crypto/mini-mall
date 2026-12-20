"use client";

import { useActionState, useState } from "react";
import {
  deleteProductAction,
  toggleProductActiveAction,
} from "@/app/admin/products/actions";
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
import type { AdminProductRowActionState } from "@/lib/admin-products";

const initialState: AdminProductRowActionState = { status: "idle" };

async function runToggle(
  prevState: AdminProductRowActionState,
  formData: FormData,
): Promise<AdminProductRowActionState> {
  const result = await toggleProductActiveAction(prevState, formData);
  return result ?? prevState;
}

async function runDelete(
  prevState: AdminProductRowActionState,
  formData: FormData,
): Promise<AdminProductRowActionState> {
  const result = await deleteProductAction(prevState, formData);
  return result ?? prevState;
}

function ToggleProductDialog({
  productId,
  productName,
  isActive,
  onClose,
}: {
  productId: string;
  productName: string;
  isActive: boolean;
  onClose: () => void;
}) {
  const [state, formAction, isPending] = useActionState(
    runToggle,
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
          <AlertDialogTitle>
            {isActive ? "下架商品？" : "上架商品？"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {isActive
              ? `下架“${productName}”后，商品将从顾客端列表、搜索和详情页隐藏；已加入购物车的商品会标记为不可购买并阻止结算，历史订单不受影响。`
              : `上架“${productName}”后，顾客端将重新可见并可购买。`}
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
            <input type="hidden" name="id" value={productId} />
            <input
              type="hidden"
              name="isActive"
              value={isActive ? "false" : "true"}
            />
            <Button
              type="submit"
              variant={isActive ? "destructive" : "default"}
              disabled={isPending}
            >
              {isPending
                ? "处理中…"
                : isActive
                  ? "确认下架"
                  : "确认上架"}
            </Button>
          </form>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function DeleteProductDialog({
  productId,
  productName,
  onClose,
}: {
  productId: string;
  productName: string;
  onClose: () => void;
}) {
  const [state, formAction, isPending] = useActionState(
    runDelete,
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
          <AlertDialogTitle>删除商品？</AlertDialogTitle>
          <AlertDialogDescription>
            删除“{productName}”后不可恢复，购物车中的该商品也会被移除。仅无历史订单的商品可删除；若已有订单，请改为下架。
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
            <input type="hidden" name="id" value={productId} />
            <Button type="submit" variant="destructive" disabled={isPending}>
              {isPending ? "删除中…" : "确认删除"}
            </Button>
          </form>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function ProductRowActions({
  productId,
  productName,
  isActive,
  hasOrders,
}: {
  productId: string;
  productName: string;
  isActive: boolean;
  hasOrders: boolean;
}) {
  const [dialog, setDialog] = useState<"toggle" | "delete" | null>(null);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-label={`${isActive ? "下架" : "上架"} ${productName}`}
        onClick={() => setDialog("toggle")}
      >
        {isActive ? "下架" : "上架"}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label={`删除 ${productName}`}
        title={
          hasOrders ? "该商品存在历史订单，只能下架" : undefined
        }
        disabled={hasOrders}
        onClick={() => setDialog("delete")}
      >
        删除
      </Button>
      {hasOrders ? (
        <span className="w-full text-xs leading-4 text-muted-foreground">
          有历史订单，仅可下架
        </span>
      ) : null}

      {dialog === "toggle" ? (
        <ToggleProductDialog
          productId={productId}
          productName={productName}
          isActive={isActive}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog === "delete" ? (
        <DeleteProductDialog
          productId={productId}
          productName={productName}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </div>
  );
}
