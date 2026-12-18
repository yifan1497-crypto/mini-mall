"use client";

import { useActionState } from "react";
import { toast } from "sonner";
import { Minus, Plus, Trash2 } from "lucide-react";
import {
  removeCartItemAction,
  updateCartItemAction,
} from "@/app/(store)/cart/actions";
import { Button } from "@/components/ui/button";
import type { CartItemActionState } from "@/lib/cart";

const initialState: CartItemActionState = { status: "idle" };

async function runUpdateCartItem(
  prevState: CartItemActionState,
  formData: FormData,
): Promise<CartItemActionState> {
  const result = await updateCartItemAction(prevState, formData);
  if (result.status === "success") {
    toast.success("购物车数量已更新。");
  } else if (result.status === "error") {
    toast.error(result.message);
  }
  return result;
}

async function runRemoveCartItem(
  prevState: CartItemActionState,
  formData: FormData,
): Promise<CartItemActionState> {
  const result = await removeCartItemAction(prevState, formData);
  if (result.status === "success") {
    toast.success("已从购物车移除。");
  } else if (result.status === "error") {
    toast.error(result.message);
  }
  return result;
}

export function CartItemControls({
  itemId,
  productName,
  quantity,
  maxQuantity,
  quantityDisabled,
}: {
  itemId: string;
  productName: string;
  quantity: number;
  maxQuantity: number;
  quantityDisabled: boolean;
}) {
  const [updateState, updateFormAction, isUpdating] = useActionState(
    runUpdateCartItem,
    initialState,
  );
  const [removeState, removeFormAction, isRemoving] = useActionState(
    runRemoveCartItem,
    initialState,
  );

  const pending = isUpdating || isRemoving;

  return (
    <div className="flex w-full flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <form
          action={updateFormAction}
          aria-label={`调整 ${productName} 数量`}
          className="flex items-center gap-2"
        >
          <input type="hidden" name="itemId" value={itemId} />
          <Button
            type="submit"
            name="quantity"
            value={String(quantity - 1)}
            variant="outline"
            size="icon-sm"
            className="size-11 sm:size-7"
            aria-label={`减少 ${productName} 数量`}
            disabled={quantityDisabled || pending || quantity <= 1}
          >
            <Minus aria-hidden="true" />
          </Button>
          <span
            className="min-w-8 text-center text-sm tabular-nums"
            aria-live="polite"
            aria-label={`${productName} 当前数量`}
          >
            {quantity}
          </span>
          <Button
            type="submit"
            name="quantity"
            value={String(quantity + 1)}
            variant="outline"
            size="icon-sm"
            className="size-11 sm:size-7"
            aria-label={`增加 ${productName} 数量`}
            disabled={
              quantityDisabled || pending || quantity >= maxQuantity
            }
          >
            <Plus aria-hidden="true" />
          </Button>
        </form>

        <form action={removeFormAction} aria-label={`删除 ${productName}`}>
          <input type="hidden" name="itemId" value={itemId} />
          <Button
            type="submit"
            variant="ghost"
            size="sm"
            className="h-11 sm:h-7"
            disabled={pending}
            aria-label={`删除 ${productName}`}
          >
            <Trash2 aria-hidden="true" />
            <span>删除</span>
          </Button>
        </form>
      </div>

      {updateState.status === "success" ? (
        <p role="status" className="text-sm text-muted-foreground">
          {updateState.message}
        </p>
      ) : null}

      {updateState.status === "error" ? (
        <p role="alert" className="text-sm text-destructive">
          {updateState.message}
        </p>
      ) : null}

      {removeState.status === "error" ? (
        <p role="alert" className="text-sm text-destructive">
          {removeState.message}
        </p>
      ) : null}
    </div>
  );
}
