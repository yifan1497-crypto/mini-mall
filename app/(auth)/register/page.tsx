import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/auth/register-form";
import { getSession } from "@/lib/auth-guards";
import { getSafeNextPath } from "@/lib/redirect";

export const metadata: Metadata = {
  title: "注册",
  description: "注册 Mini Mall Coffee 账号。",
};

export default async function RegisterPage({
  searchParams,
}: PageProps<"/register">) {
  const params = await searchParams;
  const nextPath = getSafeNextPath(params.next);
  const session = await getSession();

  if (session) {
    redirect(nextPath);
  }

  return <RegisterForm nextPath={nextPath} />;
}
