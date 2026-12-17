"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { APIError } from "better-auth/api";
import { auth } from "@/lib/auth";
import {
  DUPLICATE_EMAIL_MESSAGE,
  LOGIN_ERROR_MESSAGE,
  validateLoginInput,
  validateRegisterInput,
  type AuthFormState,
} from "@/lib/auth-validation";
import { getSafeNextPath } from "@/lib/redirect";

function readFormString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function isDuplicateEmailError(error: unknown): boolean {
  return (
    error instanceof APIError &&
    error.body?.code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"
  );
}

export async function registerAction(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const nextPath = getSafeNextPath(readFormString(formData, "next"));
  const input = {
    name: readFormString(formData, "name"),
    email: readFormString(formData, "email"),
    password: readFormString(formData, "password"),
    confirmPassword: readFormString(formData, "confirmPassword"),
  };

  const validation = validateRegisterInput(input);

  if (!validation.ok) {
    return {
      status: "error",
      fieldErrors: validation.fieldErrors,
      values: validation.values,
    };
  }

  try {
    // signUpEmail 默认 autoSignIn，会创建会话并由 nextCookies() 写入 HttpOnly Cookie。
    await auth.api.signUpEmail({
      body: {
        name: validation.values.name,
        email: validation.values.email,
        password: validation.values.password,
      },
    });
  } catch (error) {
    if (isDuplicateEmailError(error)) {
      return {
        status: "error",
        fieldErrors: { email: DUPLICATE_EMAIL_MESSAGE },
        values: {
          name: validation.values.name,
          email: validation.values.email,
        },
      };
    }

    return {
      status: "error",
      formError: "注册失败，请稍后重试。",
      values: {
        name: validation.values.name,
        email: validation.values.email,
      },
    };
  }

  revalidatePath("/", "layout");
  redirect(nextPath);
}

export async function loginAction(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const nextPath = getSafeNextPath(readFormString(formData, "next"));
  const validation = validateLoginInput({
    email: readFormString(formData, "email"),
    password: readFormString(formData, "password"),
  });

  if (!validation.ok) {
    return {
      status: "error",
      formError: LOGIN_ERROR_MESSAGE,
      values: { email: readFormString(formData, "email").trim() },
    };
  }

  try {
    await auth.api.signInEmail({
      body: {
        email: validation.values.email,
        password: validation.values.password,
      },
    });
  } catch {
    // PRD §6.4 / §10.4：统一提示，不区分邮箱不存在与密码错误。
    return {
      status: "error",
      formError: LOGIN_ERROR_MESSAGE,
      values: { email: validation.values.email },
    };
  }

  revalidatePath("/", "layout");
  redirect(nextPath);
}

export async function logoutAction(): Promise<void> {
  await auth.api.signOut({
    headers: await headers(),
  });

  revalidatePath("/", "layout");
  redirect("/");
}
