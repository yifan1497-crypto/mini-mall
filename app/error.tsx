"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ArrowLeft, AlertTriangle, RotateCcw } from "lucide-react";
import { SiteFooter } from "@/components/store/site-footer";
import { SiteHeader } from "@/components/store/site-header";
import { Button } from "@/components/ui/button";

export default function Error({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main id="main-content" tabIndex={-1} className="flex flex-1 items-center outline-none">
        <section
          aria-labelledby="error-heading"
          className="mx-auto flex w-full max-w-6xl flex-col items-center px-gutter py-section text-center"
        >
          <div className="flex size-14 items-center justify-center rounded-full bg-secondary text-primary">
            <AlertTriangle className="size-6" aria-hidden="true" />
          </div>
          <p className="mt-6 text-xs tracking-[0.2em] text-muted-foreground">
            SOMETHING WENT WRONG
          </p>
          <h1
            id="error-heading"
            className="mt-2 text-3xl text-primary sm:text-4xl"
          >
            页面出了点问题
          </h1>
          <p className="mt-4 max-w-md text-base leading-8 text-muted-foreground">
            加载这个页面时发生了错误。你可以重试，或者先返回首页、逛逛商品列表。
            如果问题持续出现，请稍后再试。
          </p>
          {error.digest ? (
            <p className="mt-2 text-xs text-muted-foreground">
              错误编号：{error.digest}
            </p>
          ) : null}
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button type="button" onClick={() => retry()}>
              <RotateCcw aria-hidden="true" />
              重试
            </Button>
            <Button asChild variant="outline">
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
