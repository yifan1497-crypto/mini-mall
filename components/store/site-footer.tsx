import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="border-t border-border/70 bg-card/60">
      <div className="mx-auto w-full max-w-6xl px-gutter py-10">
        <div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
          <div className="max-w-sm">
            <p className="font-heading text-lg font-semibold tracking-[0.14em] text-primary">
              MINI MALL
            </p>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              少量、精选、有产地故事的精品咖啡豆。这是一个学习演示项目，不接真实支付。
            </p>
          </div>

          <div className="flex flex-wrap gap-x-10 gap-y-4 text-sm">
            <Link
              href="/about"
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              关于
            </Link>
            <Link
              href="/privacy"
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              隐私与演示说明
            </Link>
            <a
              href="mailto:hello@minimall.example"
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              hello@minimall.example
            </a>
          </div>
        </div>

        <p className="mt-8 border-t border-border/60 pt-5 text-xs text-muted-foreground">
          © 2026 Mini Mall Coffee · 学习演示项目
        </p>
      </div>
    </footer>
  );
}
