import Link from "next/link";
import { ChevronDown, ShoppingBag } from "lucide-react";
import { UserMenu, type HeaderUser } from "@/components/auth/user-menu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SkipLink } from "@/components/skip-link";
import { formatCartBadgeCount } from "@/lib/cart";

const primaryNav = [
  { href: "/", label: "首页" },
  { href: "/products", label: "商品" },
  { href: "/orders", label: "我的订单" },
] as const;

export function SiteHeader({
  user,
  cartItemCount = 0,
}: {
  user?: HeaderUser | null;
  cartItemCount?: number;
}) {
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/90 backdrop-blur">
      <SkipLink />
      <div className="mx-auto w-full max-w-6xl px-gutter">
        <div className="flex h-16 items-center justify-between gap-3">
          <Link
            href="/"
            className="flex min-w-0 items-baseline gap-2"
          >
            <span className="truncate font-heading text-xl font-semibold tracking-[0.14em] text-primary">
              MINI MALL
            </span>
            <span className="hidden text-xs tracking-[0.2em] text-muted-foreground sm:inline">
              小份精选咖啡
            </span>
            <span className="sr-only">首页</span>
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
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="h-11 px-2 sm:h-7"
            >
              <Link
                href="/cart"
                aria-label={`购物车，${cartItemCount} 件商品`}
              >
                <ShoppingBag aria-hidden="true" />
                <span className="hidden sm:inline">购物车</span>
                <Badge
                  variant="secondary"
                  aria-hidden="true"
                  data-testid="cart-badge"
                  className="ml-0.5 px-1.5 tabular-nums"
                >
                  {formatCartBadgeCount(cartItemCount)}
                </Badge>
              </Link>
            </Button>
            {user ? (
              <UserMenu user={user} />
            ) : (
              <Button
                asChild
                variant="outline"
                size="sm"
                className="h-11 px-3 sm:h-7"
              >
                <Link href="/login">登录</Link>
              </Button>
            )}
          </div>
        </div>

        <details className="group border-t border-border/60 md:hidden">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 py-2.5 text-sm font-medium text-muted-foreground [&::-webkit-details-marker]:hidden">
            <span>导航菜单</span>
            <ChevronDown
              className="size-4 shrink-0 transition-transform group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <nav
            aria-label="移动端导航"
            className="flex flex-col gap-1 pb-3 text-sm"
          >
            {primaryNav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="flex min-h-11 items-center rounded-md px-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </details>
      </div>
    </header>
  );
}
