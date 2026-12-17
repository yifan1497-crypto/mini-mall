import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth-guards";

export const metadata: Metadata = {
  title: "结算",
  description: "确认收货信息并提交演示订单。",
};

export default async function CheckoutPage() {
  await requireUser("/checkout");

  return (
    <section className="mx-auto flex w-full max-w-6xl flex-col items-center px-gutter py-section text-center">
      <p className="text-xs tracking-[0.2em] text-muted-foreground">CHECKOUT</p>
      <h1 className="mt-2 text-3xl text-primary sm:text-4xl">结算</h1>
      <p className="mt-4 max-w-md text-base leading-8 text-muted-foreground">
        登录校验已生效。结算表单与模拟支付将在购物车完成后开放。
      </p>
      <Button asChild variant="outline" className="mt-6">
        <Link href="/cart">返回购物车</Link>
      </Button>
    </section>
  );
}
