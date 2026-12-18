import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { buildLoginRedirect } from "@/lib/redirect";

/**
 * 读取当前请求的会话。Next.js 16 的 headers() 是异步 API。
 * 注意：页面守卫只改善体验；Server Action 内仍必须重新调用守卫。
 */
export async function getSession() {
  return auth.api.getSession({
    headers: await headers(),
  });
}

/**
 * 要求已登录；未登录跳转登录页，并记录站内返回地址 next。
 * 返回的 session 一定非空。
 */
export async function requireUser(nextPath?: string) {
  const session = await getSession();

  if (!session) {
    redirect(buildLoginRedirect(nextPath));
  }

  return session;
}

/** 要求管理员；未登录先去登录页，已登录但非管理员回首页。 */
export async function requireAdmin(nextPath?: string) {
  const session = await requireUser(nextPath);

  if (session.user.role !== "ADMIN") {
    redirect("/");
  }

  return session;
}

export type AdminActionGuardResult =
  | { ok: true; session: NonNullable<Awaited<ReturnType<typeof getSession>>> }
  | { ok: false; reason: "UNAUTHENTICATED" | "FORBIDDEN" };

/**
 * 后台 Server Action 的权限守卫。
 * 页面守卫只负责 UX；每个后台写操作必须在 action 首行再次校验角色，
 * 且不信任任何前端传入的角色/用户 ID。
 */
export async function requireAdminAction(): Promise<AdminActionGuardResult> {
  const session = await getSession();

  if (!session) {
    return { ok: false, reason: "UNAUTHENTICATED" };
  }

  if (session.user.role !== "ADMIN") {
    return { ok: false, reason: "FORBIDDEN" };
  }

  return { ok: true, session };
}
