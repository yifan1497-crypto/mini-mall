"use client";

import { useActionState } from "react";
import { toast } from "sonner";
import { addToCartAction } from "@/app/(store)/cart/actions";
import { Button } from "@/components/ui/button";
import type { AddToCartState } from "@/lib/cart";

const initialState: AddToCartState = { status: "idle" };

async function runAddToCart(
  prevState: AddToCartState,
  formData: FormData,
): Promise<AddToCartState> {
  const result = await addToCartAction(prevState, formData);
  if (result.status === "success") {
    toast.success(
      result.adjusted ? "已按库存上限调整购物车数量。" : "商品已加入购物车。",
    );
  } else if (result.status === "error") {
    toast.error(result.message);
  }
  return result;
}

export function AddToCartForm({
  slug,
  maxQuantity,
  soldOut,
}: {
  slug: string;
  maxQuantity: number;
  soldOut: boolean;
}) {
  const [state, formAction, isPending] = useActionState(
    runAddToCart,
    initialState,
  );

  const quantityOptions = Array.from(
    { length: maxQuantity },
    (_, index) => index + 1,
  );

  return (
    <div className="flex flex-col gap-3">
      <form action={formAction} className="flex flex-wrap items-end gap-4">
        <input type="hidden" name="slug" value={slug} />
        <div className="flex flex-col gap-2">
          <label htmlFor="quantity" className="text-sm font-medium">
            数量
          </label>
          <select
            id="quantity"
            name="quantity"
            defaultValue={soldOut ? "" : "1"}
            disabled={soldOut}
            className="h-11 min-w-20 rounded-lg border border-input bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {soldOut ? (
              <option value="">—</option>
            ) : (
              quantityOptions.map((quantity) => (
                <option key={quantity} value={quantity}>
                  {quantity}
                </option>
              ))
            )}
          </select>
        </div>

        <Button
          type="submit"
          size="lg"
          className="h-11 sm:h-9"
          disabled={soldOut || isPending}
        >
          {soldOut ? "售罄" : isPending ? "加入中…" : "加入购物车"}
        </Button>
      </form>

      {state.status === "success" ? (
        <p role="status" className="text-sm text-foreground">
          {state.message}
        </p>
      ) : null}

      {state.status === "error" ? (
        <p role="alert" className="text-sm text-destructive">
          {state.message}
        </p>
      ) : null}
    </div>
  );
}
