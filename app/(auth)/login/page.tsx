import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/login-form";
import { getSession } from "@/lib/auth-guards";
import { getSafeNextPath } from "@/lib/redirect";

export const metadata: Metadata = {
  title: "登录",
  description: "登录 Mini Mall Coffee 账号。",
};

export default async function LoginPage({
  searchParams,
}: PageProps<"/login">) {
  const params = await searchParams;
  const nextPath = getSafeNextPath(params.next);
  const session = await getSession();

  if (session) {
    redirect(nextPath);
  }

  return <LoginForm nextPath={nextPath} />;
}
