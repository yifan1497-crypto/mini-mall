import type { Metadata } from "next";
import { randomUUID } from "node:crypto";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckoutForm } from "@/components/store/checkout-form";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/auth-guards";
import { calculateCartSummary } from "@/lib/cart";
import { getCartForUser } from "@/lib/cart-operations";
import { isRemoteImageUrl } from "@/lib/images";
import { formatPriceCents } from "@/lib/money";

export const metadata: Metadata = {
  title: "结算",
  description: "填写收货信息并确认订单摘要。",
};

export default async function CheckoutPage() {
  const session = await requireUser("/checkout");
  const items = await getCartForUser(session.user.id);

  // 进入结算的前置条件：购物车非空且全部商品可购买（PRD §6.6）。
  if (items.length === 0) {
    redirect("/cart?notice=empty");
  }
  if (items.some((item) => item.availability !== "AVAILABLE")) {
    redirect("/cart?notice=unavailable");
  }

  const idempotencyKey = randomUUID();
  const summary = calculateCartSummary(
    items.map((item) => ({
      priceCents: item.product.priceCents,
      quantity: item.quantity,
    })),
  );

  return (
    <section className="mx-auto w-full max-w-6xl px-gutter py-section">
      <div>
        <p className="text-xs tracking-[0.2em] text-muted-foreground">
          CHECKOUT
        </p>
        <h1 className="mt-2 text-3xl text-primary sm:text-4xl">结算</h1>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          整车结算，不支持部分商品结算。演示项目不支持真实支付。
        </p>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <Card className="min-w-0 gap-0 py-0">
          <div className="p-5 sm:p-6">
            <h2 className="font-heading text-xl text-primary">收货信息</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              仅用于本次订单，不保存到地址簿。
            </p>
            <div className="mt-5">
              <CheckoutForm
                totalCents={summary.totalCents}
                idempotencyKey={idempotencyKey}
              />
            </div>
          </div>
        </Card>

        <Card className="min-w-0 gap-0 py-0 lg:sticky lg:top-24">
          <div className="flex flex-col gap-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-heading text-lg text-primary">订单摘要</h2>
              <Link
                href="/cart"
                className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                返回购物车修改
              </Link>
            </div>

            <ul className="flex flex-col gap-3" aria-label="结算商品">
              {items.map((item) => (
                <li key={item.id} className="flex items-start gap-3">
                  <Image
                    src={item.product.imageUrl}
                    alt={`${item.product.name} 咖啡豆主图`}
                    width={56}
                    height={56}
                    sizes="56px"
                    loading="lazy"
                    unoptimized={isRemoteImageUrl(item.product.imageUrl)}
                    className="aspect-square shrink-0 rounded-lg border border-border/60 object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm leading-snug font-medium">
                      {item.product.name}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {item.product.weightGrams}g × {item.quantity}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm tabular-nums">
                    {formatPriceCents(item.lineTotalCents)}
                  </p>
                </li>
              ))}
            </ul>

            <dl className="flex flex-col gap-2 border-t border-border/70 pt-3 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">商品件数</dt>
                <dd className="tabular-nums">{summary.itemCount} 件</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">商品小计</dt>
                <dd className="tabular-nums">
                  {formatPriceCents(summary.subtotalCents)}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">运费</dt>
                <dd>
                  {summary.shippingCents === 0
                    ? "包邮"
                    : formatPriceCents(summary.shippingCents)}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">税费</dt>
                <dd>
                  {summary.taxCents === 0
                    ? "无税"
                    : formatPriceCents(summary.taxCents)}
                </dd>
              </div>
              <div className="mt-2 flex justify-between gap-4 border-t border-border/70 pt-3 text-base font-medium">
                <dt>合计</dt>
                <dd className="tabular-nums">
                  {formatPriceCents(summary.totalCents)}
                </dd>
              </div>
            </dl>

            <p className="text-xs leading-5 text-muted-foreground">
              演示项目：全场包邮、无税，不接真实支付，不收集支付卡信息。
            </p>
          </div>
        </Card>
      </div>
    </section>
  );
}
