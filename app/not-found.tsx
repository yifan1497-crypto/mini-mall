import Link from "next/link";
import { ArrowLeft, SearchX } from "lucide-react";
import { SiteFooter } from "@/components/store/site-footer";
import { SiteHeader } from "@/components/store/site-header";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main id="main-content" tabIndex={-1} className="flex flex-1 items-center outline-none">
        <section
          aria-labelledby="not-found-heading"
          className="mx-auto flex w-full max-w-6xl flex-col items-center px-gutter py-section text-center"
        >
          <div className="flex size-14 items-center justify-center rounded-full bg-secondary text-primary">
            <SearchX className="size-6" aria-hidden="true" />
          </div>
          <p className="mt-6 text-xs tracking-[0.2em] text-muted-foreground">
            404 · PAGE NOT FOUND
          </p>
          <h1
            id="not-found-heading"
            className="mt-2 text-3xl text-primary sm:text-4xl"
          >
            页面未找到
          </h1>
          <p className="mt-4 max-w-md text-base leading-8 text-muted-foreground">
            你访问的商品或页面可能已下架、已被移动，或者链接有误。
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button asChild>
              <Link href="/">
                <ArrowLeft aria-hidden="true" />
                返回首页
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/products">浏览咖啡豆</Link>
            </Button>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
