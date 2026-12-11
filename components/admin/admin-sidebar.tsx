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

/**
 * 后台侧边栏占位。
 * M5-01 会在 /admin 布局中接入权限守卫并挂载此组件。
 */
export function AdminSidebar() {
  return (
    <aside className="flex h-full w-60 flex-col border-r border-border bg-card/60">
      <div className="border-b border-border/70 px-5 py-5">
        <p className="font-heading text-lg font-semibold text-primary">
          后台管理
        </p>
        <p className="mt-1 text-xs text-muted-foreground">M5 阶段接入</p>
      </div>

      <nav className="flex flex-1 flex-col gap-1 p-3" aria-label="后台导航">
        {adminNav.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="flex items-center gap-3 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <item.icon className="size-4" aria-hidden="true" />
            {item.label}
          </Link>
        ))}
      </nav>

      <div className="border-t border-border/70 p-3">
        <Link
          href="/"
          className="flex items-center gap-3 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <Store className="size-4" aria-hidden="true" />
          返回商店
        </Link>
      </div>
    </aside>
  );
}
