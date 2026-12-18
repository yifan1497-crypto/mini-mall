"use client";

import { useActionState, useState } from "react";
import {
  confirmMockPaymentAction,
  validateShippingAction,
} from "@/app/(store)/checkout/actions";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type {
  CheckoutFormState,
  ConfirmPaymentState,
} from "@/lib/checkout-validation";
import { formatPriceCents } from "@/lib/money";

const initialFormState: CheckoutFormState = { status: "idle" };
const initialConfirmState: ConfirmPaymentState = { status: "idle" };

export function CheckoutForm({
  totalCents,
  idempotencyKey,
}: {
  totalCents: number;
  idempotencyKey: string;
}) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  async function runValidation(
    prevState: CheckoutFormState,
    formData: FormData,
  ): Promise<CheckoutFormState> {
    const result = await validateShippingAction(prevState, formData);
    if (result.status === "ready") {
      setConfirmError(null);
      setDialogOpen(true);
    }
    return result;
  }

  async function runConfirm(
    prevState: ConfirmPaymentState,
    formData: FormData,
  ): Promise<ConfirmPaymentState> {
    const result = await confirmMockPaymentAction(prevState, formData);
    if (result?.status === "error") {
      setConfirmError(result.message);
    }
    return result ?? prevState;
  }

  const [state, formAction, isValidating] = useActionState(
    runValidation,
    initialFormState,
  );
  const [, confirmFormAction, isConfirming] = useActionState(
    runConfirm,
    initialConfirmState,
  );

  const fieldErrors = state.status === "error" ? state.fieldErrors : undefined;
  const formError = state.status === "error" ? state.formError : undefined;
  const values =
    state.status === "error" || state.status === "ready"
      ? state.values
      : undefined;
  const readyValues = state.status === "ready" ? state.values : null;

  return (
    <>
      <form
        action={formAction}
        noValidate
        aria-label="收货信息表单"
        className="space-y-5"
      >
        {formError ? (
          <p
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {formError}
          </p>
        ) : null}

        <div className="space-y-2">
          <Label htmlFor="checkout-name">收货人姓名</Label>
          <Input
            id="checkout-name"
            name="name"
            type="text"
            autoComplete="name"
            placeholder="2~30 个字符"
            defaultValue={values?.name ?? ""}
            aria-invalid={Boolean(fieldErrors?.name)}
            aria-describedby={
              fieldErrors?.name ? "checkout-name-error" : undefined
            }
          />
          {fieldErrors?.name ? (
            <p id="checkout-name-error" className="text-sm text-destructive">
              {fieldErrors.name}
            </p>
          ) : null}
        </div>

        <div className="space-y-2">
          <Label htmlFor="checkout-phone">手机号</Label>
          <Input
            id="checkout-phone"
            name="phone"
            type="tel"
            inputMode="numeric"
            autoComplete="tel"
            placeholder="11 位数字手机号"
            defaultValue={values?.phone ?? ""}
            aria-invalid={Boolean(fieldErrors?.phone)}
            aria-describedby={
              fieldErrors?.phone ? "checkout-phone-error" : undefined
            }
          />
          {fieldErrors?.phone ? (
            <p id="checkout-phone-error" className="text-sm text-destructive">
              {fieldErrors.phone}
            </p>
          ) : null}
        </div>

        <div className="space-y-2">
          <Label htmlFor="checkout-address">收货地址</Label>
          <Textarea
            id="checkout-address"
            name="address"
            rows={4}
            autoComplete="street-address"
            placeholder="省市区、街道与门牌号，5~200 个字符"
            defaultValue={values?.address ?? ""}
            aria-invalid={Boolean(fieldErrors?.address)}
            aria-describedby={
              fieldErrors?.address ? "checkout-address-error" : undefined
            }
          />
          {fieldErrors?.address ? (
            <p
              id="checkout-address-error"
              className="text-sm text-destructive"
            >
              {fieldErrors.address}
            </p>
          ) : null}
        </div>

        <Button
          type="submit"
          size="lg"
          className="h-11 w-full sm:h-9"
          disabled={isValidating}
        >
          {isValidating ? "提交中…" : "提交订单"}
        </Button>

        <p className="text-xs leading-5 text-muted-foreground">
          演示项目不收集支付卡信息，提交后需在模拟支付确认框中确认。
        </p>
      </form>

      <AlertDialog
        open={dialogOpen}
        onOpenChange={(open) => {
          if (!isConfirming) {
            setDialogOpen(open);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>模拟支付确认</AlertDialogTitle>
            <AlertDialogDescription>
              请确认本次应付金额。演示项目不会真实扣款，也不会收集支付卡信息。
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="rounded-lg bg-muted/50 px-4 py-3 text-center">
            <p className="text-xs text-muted-foreground">应付金额</p>
            <p className="mt-1 font-heading text-2xl text-primary tabular-nums">
              {formatPriceCents(totalCents)}
            </p>
          </div>

          {confirmError ? (
            <p
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {confirmError}
            </p>
          ) : null}

          <AlertDialogFooter>
            <AlertDialogCancel type="button" disabled={isConfirming}>
              取消
            </AlertDialogCancel>
            {readyValues ? (
              <form action={confirmFormAction}>
                <input
                  type="hidden"
                  name="idempotencyKey"
                  value={idempotencyKey}
                />
                <input type="hidden" name="name" value={readyValues.name} />
                <input type="hidden" name="phone" value={readyValues.phone} />
                <input
                  type="hidden"
                  name="address"
                  value={readyValues.address}
                />
                <Button type="submit" disabled={isConfirming}>
                  {isConfirming ? "支付中…" : "确认支付"}
                </Button>
              </form>
            ) : null}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
