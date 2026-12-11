import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

/**
 * 读取当前请求的会话。Next.js 16 的 headers() 是异步 API。
 * 注意：页面守卫只改善体验；Server Action 内仍必须重新调用守卫。
 */
export async function getSession() {
  return auth.api.getSession({
    headers: await headers(),
  });
}

/** 要求已登录；未登录跳转登录页。返回的 session 一定非空。 */
export async function requireUser() {
  const session = await getSession();

  if (!session) {
    redirect("/login");
  }

  return session;
}

/** 要求管理员；未登录先去登录页，已登录但非管理员回首页。 */
export async function requireAdmin() {
  const session = await requireUser();

  if (session.user.role !== "ADMIN") {
    redirect("/");
  }

  return session;
}
