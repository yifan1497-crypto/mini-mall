import Link from "next/link";
import type { ReactNode } from "react";
import { SkipLink } from "@/components/skip-link";
import { Button } from "@/components/ui/button";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SkipLink />
      <header className="border-b border-border/70">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-gutter">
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
          <Button asChild variant="ghost" size="sm">
            <Link href="/products">浏览咖啡豆</Link>
          </Button>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="flex flex-1 items-center justify-center px-gutter py-12 outline-none"
      >
        <div className="w-full max-w-md rounded-xl border border-border/70 bg-card/50 p-6 sm:p-8">
          {children}
        </div>
      </main>
    </div>
  );
}
