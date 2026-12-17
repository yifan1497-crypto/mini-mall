import Link from "next/link";
import { ShoppingBag } from "lucide-react";
import { UserMenu, type HeaderUser } from "@/components/auth/user-menu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const primaryNav = [
  { href: "/", label: "首页" },
  { href: "/products", label: "商品" },
  { href: "/orders", label: "我的订单" },
] as const;

export function SiteHeader({ user }: { user?: HeaderUser | null }) {
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/90 backdrop-blur">
      <div className="mx-auto w-full max-w-6xl px-gutter">
        <div className="flex h-16 items-center justify-between gap-3">
          <Link
            href="/"
            className="flex min-w-0 items-baseline gap-2"
            aria-label="Mini Mall Coffee 首页"
          >
            <span className="truncate font-heading text-xl font-semibold tracking-[0.14em] text-primary">
              MINI MALL
            </span>
            <span className="hidden text-xs tracking-[0.2em] text-muted-foreground sm:inline">
              小份精选咖啡
            </span>
          </Link>

          <nav
            className="hidden items-center gap-6 text-sm md:flex"
            aria-label="主导航"
          >
            {primaryNav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="text-muted-foreground transition-colors hover:text-foreground"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-1.5">
            <Button asChild variant="ghost" size="sm">
              <Link href="/cart" aria-label="购物车，0 件商品">
                <ShoppingBag aria-hidden="true" />
                <span className="hidden sm:inline">购物车</span>
                <Badge
                  variant="secondary"
                  className="ml-0.5 px-1.5 tabular-nums"
                >
                  0
                </Badge>
              </Link>
            </Button>
            {user ? (
              <UserMenu user={user} />
            ) : (
              <Button asChild variant="outline" size="sm">
                <Link href="/login">登录</Link>
              </Button>
            )}
          </div>
        </div>

        <nav
          className="flex items-center gap-5 border-t border-border/60 py-2.5 text-sm md:hidden"
          aria-label="移动端导航"
        >
          {primaryNav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
