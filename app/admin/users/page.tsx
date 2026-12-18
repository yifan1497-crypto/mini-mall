import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth-guards";

export const metadata: Metadata = {
  title: "用户列表",
};

export default async function AdminUsersPage() {
  await requireAdmin();

  return (
    <section
      aria-labelledby="admin-users-heading"
      className="mx-auto w-full max-w-5xl px-5 py-8 sm:px-8"
    >
      <p className="text-xs tracking-[0.2em] text-muted-foreground">USERS</p>
      <h1
        id="admin-users-heading"
        className="mt-2 text-2xl text-primary sm:text-3xl"
      >
        用户列表
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
        只读用户列表与搜索功能将在 M5-08 接入。
      </p>
    </section>
  );
}
