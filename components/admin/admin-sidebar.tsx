import Link from "next/link";
import {
  LayoutDashboard,
  Package,
  ReceiptText,
  Store,
  Users,
} from "lucide-react";

const adminNav = [
  { href: "/admin", label: "看板", icon: LayoutDashboard },
  { href: "/admin/products", label: "商品", icon: Package },
  { href: "/admin/orders", label: "订单", icon: ReceiptText },
  { href: "/admin/users", label: "用户", icon: Users },
] as const;

export function AdminSidebar({
  adminName,
  adminEmail,
}: {
  adminName?: string;
  adminEmail?: string;
}) {
  return (
    <aside className="flex w-full shrink-0 flex-col border-b border-border bg-card/60 md:h-dvh md:w-60 md:sticky md:top-0 md:border-r md:border-b-0">
      <div className="border-b border-border/70 px-5 py-5">
        <Link href="/admin" className="block">
          <p className="font-heading text-lg font-semibold text-primary">
            后台管理
          </p>
          <p className="mt-1 text-xs tracking-[0.16em] text-muted-foreground">
            MINI MALL ADMIN
          </p>
        </Link>
        {adminName || adminEmail ? (
          <div className="mt-3 text-xs text-muted-foreground">
            {adminName ? (
              <p className="truncate font-medium text-foreground">
                {adminName}
              </p>
            ) : null}
            {adminEmail ? (
              <p className="truncate">{adminEmail}</p>
            ) : null}
          </div>
        ) : null}
      </div>

      <nav
        className="flex flex-row gap-1 overflow-x-auto p-3 md:flex-1 md:flex-col md:overflow-x-visible"
        aria-label="后台导航"
      >
        {adminNav.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="flex shrink-0 items-center gap-3 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <item.icon className="size-4" aria-hidden="true" />
            {item.label}
          </Link>
        ))}
      </nav>

      <div className="border-t border-border/70 p-3">
        <Link
          href="/"
          className="flex items-center gap-3 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Store className="size-4" aria-hidden="true" />
          返回商店
        </Link>
      </div>
    </aside>
  );
}
