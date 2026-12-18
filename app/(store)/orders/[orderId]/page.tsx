import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { OrderDetails } from "@/components/store/order-details";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth-guards";
import { getOrderForUser } from "@/lib/order-queries";
import { getOrderStatusLabel } from "@/lib/orders";

export const metadata: Metadata = {
  title: "订单详情",
  description: "查看订单商品快照、收货信息与金额。",
};

export default async function OrderDetailPage({
  params,
}: PageProps<"/orders/[orderId]">) {
  const { orderId } = await params;
  const session = await requireUser(`/orders/${encodeURIComponent(orderId)}`);

  // 归属校验：只查询当前用户自己的订单；不存在或他人订单一律 404。
  const order = await getOrderForUser(session.user.id, orderId);

  if (!order) {
    notFound();
  }

  return (
    <section className="mx-auto w-full max-w-4xl px-gutter py-section">
      <div>
        <Link
          href="/orders"
          className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          ← 返回我的订单
        </Link>
        <p className="mt-4 text-xs tracking-[0.2em] text-muted-foreground">
          ORDER DETAIL
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-3xl text-primary sm:text-4xl">订单详情</h1>
          <Badge variant="secondary">{getOrderStatusLabel(order.status)}</Badge>
        </div>
        <p className="mt-3 text-sm text-muted-foreground">
          订单号{" "}
          <span
            data-testid="order-number"
            className="font-medium text-foreground tabular-nums"
          >
            {order.orderNo}
          </span>
        </p>
      </div>

      <div className="mt-8">
        <OrderDetails order={order} />
      </div>

      <div className="mt-8 flex flex-wrap gap-3">
        <Button asChild variant="outline">
          <Link href="/orders">返回我的订单</Link>
        </Button>
        <Button asChild>
          <Link href="/products">继续逛逛</Link>
        </Button>
      </div>
    </section>
  );
}
