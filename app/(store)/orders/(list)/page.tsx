import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/auth-guards";
import { isRemoteImageUrl } from "@/lib/images";
import { formatPriceCents } from "@/lib/money";
import { getOrdersForUser } from "@/lib/order-queries";
import { formatOrderDateTime, getOrderStatusLabel } from "@/lib/orders";

export const metadata: Metadata = {
  title: "我的订单",
  description: "查看我的历史订单。",
};

export default async function OrdersPage() {
  const session = await requireUser("/orders");
  const orders = await getOrdersForUser(session.user.id);

  return (
    <section className="mx-auto w-full max-w-4xl px-gutter py-section">
      <div>
        <p className="text-xs tracking-[0.2em] text-muted-foreground">
          MY ORDERS
        </p>
        <h1 className="mt-2 text-3xl text-primary sm:text-4xl">我的订单</h1>
      </div>

      {orders.length === 0 ? (
        <Card className="mt-8 gap-0 py-0">
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <p className="font-heading text-xl text-primary">暂无订单</p>
            <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
              还没有下单记录，去挑一包喜欢的咖啡豆吧。
            </p>
            <Button asChild className="mt-5">
              <Link href="/products">去逛逛</Link>
            </Button>
          </div>
        </Card>
      ) : (
        <ul aria-label="我的订单" className="mt-8 flex flex-col gap-4">
          {orders.map((order) => {
            const itemCount = order.items.reduce(
              (sum, item) => sum + item.quantity,
              0,
            );
            const extraCount = order.items.length - 3;

            return (
              <li key={order.id}>
                <article aria-label={`订单 ${order.orderNo}`}>
                  <Card className="gap-0 py-0 transition-shadow hover:shadow-md has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-ring">
                    <div className="flex flex-col gap-4 p-4 sm:p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <Link
                            href={`/orders/${order.id}`}
                            className="font-medium tabular-nums underline-offset-4 hover:underline"
                          >
                            {order.orderNo}
                          </Link>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {formatOrderDateTime(order.createdAt)} · 共{" "}
                            {itemCount} 件商品
                          </p>
                        </div>
                        <Badge variant="secondary">
                          {getOrderStatusLabel(order.status)}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="flex min-w-0 items-center gap-2">
                          <div className="flex items-center gap-1.5">
                            {order.items.slice(0, 3).map((item) => (
                              <Image
                                key={item.id}
                                src={item.imageUrl}
                                alt={`${item.productName} 咖啡豆主图`}
                                width={48}
                                height={48}
                                sizes="48px"
                                loading="lazy"
                                unoptimized={isRemoteImageUrl(item.imageUrl)}
                                className="aspect-square rounded-lg border border-border/60 object-cover"
                              />
                            ))}
                            {extraCount > 0 ? (
                              <span className="text-xs text-muted-foreground">
                                +{extraCount}
                              </span>
                            ) : null}
                          </div>
                          <p className="min-w-0 truncate text-sm text-muted-foreground">
                            {order.items
                              .map((item) => item.productName)
                              .join("、")}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-xs text-muted-foreground">
                            应付总额
                          </p>
                          <p className="font-medium tabular-nums">
                            {formatPriceCents(order.totalCents)}
                          </p>
                        </div>
                      </div>

                      <div>
                        <Button asChild variant="outline" size="sm">
                          <Link href={`/orders/${order.id}`}>查看详情</Link>
                        </Button>
                      </div>
                    </div>
                  </Card>
                </article>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
