import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth-guards";

export const metadata: Metadata = {
  title: "我的订单",
  description: "查看我的历史订单。",
};

export default async function OrdersPage() {
  await requireUser("/orders");

  return (
    <section className="mx-auto flex w-full max-w-6xl flex-col items-center px-gutter py-section text-center">
      <p className="text-xs tracking-[0.2em] text-muted-foreground">
        MY ORDERS
      </p>
      <h1 className="mt-2 text-3xl text-primary sm:text-4xl">我的订单</h1>
      <p className="mt-4 max-w-md text-base leading-8 text-muted-foreground">
        登录校验已生效。订单列表与详情将在下单流程完成后开放。
      </p>
      <Button asChild variant="outline" className="mt-6">
        <Link href="/products">去挑选咖啡豆</Link>
      </Button>
    </section>
  );
}
