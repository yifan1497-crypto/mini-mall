"use client";

import Link from "next/link";
import { useActionState } from "react";
import { loginAction } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AuthFormState } from "@/lib/auth-validation";
import { withNextParam } from "@/lib/redirect";

const initialState: AuthFormState = { status: "idle" };

export function LoginForm({ nextPath = "/" }: { nextPath?: string }) {
  const [state, formAction, isPending] = useActionState(
    loginAction,
    initialState,
  );

  const formError = state.status === "error" ? state.formError : undefined;
  const values = state.status === "error" ? state.values : undefined;

  return (
    <form
      action={formAction}
      noValidate
      aria-label="登录表单"
      className="space-y-5"
    >
      <input type="hidden" name="next" value={nextPath} />
      <div className="space-y-2">
        <h1 className="text-2xl text-primary sm:text-3xl">登录账号</h1>
        <p className="text-sm leading-6 text-muted-foreground">
          登录后可以继续加购、结算和查看订单。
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
        <Label htmlFor="login-email">邮箱</Label>
        <Input
          id="login-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="name@example.com"
          defaultValue={values?.email ?? ""}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="login-password">密码</Label>
        <Input
          id="login-password"
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder="输入密码"
        />
      </div>

      <Button type="submit" size="lg" className="w-full" disabled={isPending}>
        {isPending ? "登录中…" : "登录"}
      </Button>

      <p className="text-center text-sm text-muted-foreground">
        还没有账号？
        <Link
          href={withNextParam("/register", nextPath)}
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          去注册
        </Link>
      </p>
    </form>
  );
}
