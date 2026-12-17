import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth-guards";

export const metadata: Metadata = {
  title: "购物车",
  description: "查看购物车中的咖啡豆。",
};

export default async function CartPage() {
  await requireUser("/cart");

  return (
    <section className="mx-auto flex w-full max-w-6xl flex-col items-center px-gutter py-section text-center">
      <p className="text-xs tracking-[0.2em] text-muted-foreground">
        SHOPPING CART
      </p>
      <h1 className="mt-2 text-3xl text-primary sm:text-4xl">购物车</h1>
      <p className="mt-4 max-w-md text-base leading-8 text-muted-foreground">
        登录校验已生效。购物车的商品列表与数量调整将在后续任务中开放。
      </p>
      <Button asChild variant="outline" className="mt-6">
        <Link href="/products">去挑选咖啡豆</Link>
      </Button>
    </section>
  );
}
