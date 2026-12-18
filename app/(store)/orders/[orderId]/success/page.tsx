import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { OrderDetails } from "@/components/store/order-details";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth-guards";
import { getOrderForUser } from "@/lib/order-queries";
import { getOrderStatusLabel } from "@/lib/orders";

export const metadata: Metadata = {
  title: "下单成功",
  description: "查看下单结果与订单摘要。",
};

export default async function OrderSuccessPage({
  params,
}: PageProps<"/orders/[orderId]/success">) {
  const { orderId } = await params;
  const session = await requireUser(
    `/orders/${encodeURIComponent(orderId)}/success`,
  );

  // 归属校验：不存在或不属于当前用户统一 404。
  const order = await getOrderForUser(session.user.id, orderId);

  if (!order) {
    notFound();
  }

  return (
    <section className="mx-auto w-full max-w-4xl px-gutter py-section">
      <div className="flex flex-col items-center text-center">
        <CheckCircle2 className="size-10 text-primary" aria-hidden="true" />
        <p className="mt-3 text-xs tracking-[0.2em] text-muted-foreground">
          ORDER CONFIRMED
        </p>
        <h1 className="mt-2 text-3xl text-primary sm:text-4xl">下单成功</h1>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          模拟支付已完成，我们已收到你的订单。
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3 text-sm">
          <span className="text-muted-foreground">订单号</span>
          <span
            data-testid="order-number"
            className="font-medium tabular-nums"
          >
            {order.orderNo}
          </span>
          <Badge variant="secondary">{getOrderStatusLabel(order.status)}</Badge>
        </div>
      </div>

      <div className="mt-8">
        <OrderDetails order={order} />
      </div>

      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button asChild size="lg">
          <Link href={`/orders/${order.id}`}>查看订单</Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link href="/products">继续逛逛</Link>
        </Button>
      </div>
    </section>
  );
}
