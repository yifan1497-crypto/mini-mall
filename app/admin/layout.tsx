import type { Metadata } from "next";
import { AdminSidebar } from "@/components/admin/admin-sidebar";
import { SkipLink } from "@/components/skip-link";
import { requireAdmin } from "@/lib/auth-guards";

export const metadata: Metadata = {
  title: {
    default: "后台管理",
    template: "%s | 后台管理 | Mini Mall Coffee",
  },
  description: "Mini Mall 管理员后台。",
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const session = await requireAdmin("/admin");

  return (
    <div className="flex min-h-dvh flex-col bg-muted/20 md:flex-row">
      <SkipLink />
      <AdminSidebar
        adminName={session.user.name}
        adminEmail={session.user.email}
      />
      <main
        id="main-content"
        tabIndex={-1}
        className="min-w-0 flex-1 outline-none"
      >
        {children}
      </main>
    </div>
  );
}
