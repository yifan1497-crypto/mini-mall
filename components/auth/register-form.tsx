"use client";

import Link from "next/link";
import { useActionState } from "react";
import { registerAction } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AuthFormState } from "@/lib/auth-validation";
import { withNextParam } from "@/lib/redirect";

const initialState: AuthFormState = { status: "idle" };

export function RegisterForm({ nextPath = "/" }: { nextPath?: string }) {
  const [state, formAction, isPending] = useActionState(
    registerAction,
    initialState,
  );

  const fieldErrors = state.status === "error" ? state.fieldErrors : undefined;
  const formError = state.status === "error" ? state.formError : undefined;
  const values = state.status === "error" ? state.values : undefined;

  return (
    <form
      action={formAction}
      noValidate
      aria-label="注册表单"
      className="space-y-5"
    >
      <input type="hidden" name="next" value={nextPath} />
      <div className="space-y-2">
        <h1 className="text-2xl text-primary sm:text-3xl">创建账号</h1>
        <p className="text-sm leading-6 text-muted-foreground">
          注册后可以加购、结算和查看订单。
        </p>
      </div>

      {formError ? (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {formError}
        </p>
      ) : null}

      <div className="space-y-2">
        <Label htmlFor="register-name">昵称</Label>
        <Input
          id="register-name"
          name="name"
          type="text"
          autoComplete="nickname"
          placeholder="2~20 个字符"
          defaultValue={values?.name ?? ""}
          aria-invalid={Boolean(fieldErrors?.name)}
          aria-describedby={fieldErrors?.name ? "register-name-error" : undefined}
        />
        {fieldErrors?.name ? (
          <p
            id="register-name-error"
            role="alert"
            className="text-sm text-destructive"
          >
            {fieldErrors.name}
          </p>
        ) : null}
      </div>

      <div className="space-y-2">
        <Label htmlFor="register-email">邮箱</Label>
        <Input
          id="register-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="name@example.com"
          defaultValue={values?.email ?? ""}
          aria-invalid={Boolean(fieldErrors?.email)}
          aria-describedby={
            fieldErrors?.email ? "register-email-error" : undefined
          }
        />
        {fieldErrors?.email ? (
          <p
            id="register-email-error"
            role="alert"
            className="text-sm text-destructive"
          >
            {fieldErrors.email}
          </p>
        ) : null}
      </div>

      <div className="space-y-2">
        <Label htmlFor="register-password">密码</Label>
        <Input
          id="register-password"
          name="password"
          type="password"
          autoComplete="new-password"
          placeholder="8~64 个字符"
          aria-invalid={Boolean(fieldErrors?.password)}
          aria-describedby={
            fieldErrors?.password ? "register-password-error" : undefined
          }
        />
        {fieldErrors?.password ? (
          <p
            id="register-password-error"
            role="alert"
            className="text-sm text-destructive"
          >
            {fieldErrors.password}
          </p>
        ) : null}
      </div>

      <div className="space-y-2">
        <Label htmlFor="register-confirm-password">确认密码</Label>
        <Input
          id="register-confirm-password"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          placeholder="再次输入密码"
          aria-invalid={Boolean(fieldErrors?.confirmPassword)}
          aria-describedby={
            fieldErrors?.confirmPassword
              ? "register-confirm-password-error"
              : undefined
          }
        />
        {fieldErrors?.confirmPassword ? (
          <p
            id="register-confirm-password-error"
            role="alert"
            className="text-sm text-destructive"
          >
            {fieldErrors.confirmPassword}
          </p>
        ) : null}
      </div>

      <Button type="submit" size="lg" className="w-full" disabled={isPending}>
        {isPending ? "注册中…" : "注册"}
      </Button>

      <p className="text-center text-sm text-muted-foreground">
        已有账号？
        <Link
          href={withNextParam("/login", nextPath)}
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          去登录
        </Link>
      </p>
    </form>
  );
}
