import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { CartItemControls } from "@/components/store/cart-item-controls";
import { ClearCartButton } from "@/components/store/clear-cart-button";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/auth-guards";
import {
  calculateCartSummary,
  CART_QUANTITY_MAX,
  getCartAvailabilityMessage,
} from "@/lib/cart";
import { getCartForUser } from "@/lib/cart-operations";
import { getCheckoutNoticeMessage } from "@/lib/checkout-validation";
import { isRemoteImageUrl } from "@/lib/images";
import { formatPriceCents } from "@/lib/money";

export const metadata: Metadata = {
  title: "购物车",
  description: "查看并调整购物车中的咖啡豆。",
};

export default async function CartPage({
  searchParams,
}: PageProps<"/cart">) {
  const params = await searchParams;
  const notice = getCheckoutNoticeMessage(params.notice);
  const session = await requireUser("/cart");
  const items = await getCartForUser(session.user.id);
  const summary = calculateCartSummary(
    items.map((item) => ({
      priceCents: item.product.priceCents,
      quantity: item.quantity,
    })),
  );
  const hasUnavailableItem = items.some(
    (item) => item.availability !== "AVAILABLE",
  );
  const canCheckout = items.length > 0 && !hasUnavailableItem;

  return (
    <section className="mx-auto w-full max-w-6xl px-gutter py-section">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs tracking-[0.2em] text-muted-foreground">
            SHOPPING CART
          </p>
          <h1 className="mt-2 text-3xl text-primary sm:text-4xl">购物车</h1>
        </div>
        {items.length > 0 ? <ClearCartButton /> : null}
      </div>

      {notice ? (
        <p
          role="alert"
          className="mt-6 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {notice}
        </p>
      ) : null}

      {items.length === 0 ? (
        <Card className="mt-8 gap-0 py-0">
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <p className="font-heading text-xl text-primary">
              购物车还是空的
            </p>
            <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
              去挑一包喜欢的咖啡豆，开启今天的手冲时光。
            </p>
            <Button asChild className="mt-5">
              <Link href="/products">去逛逛</Link>
            </Button>
          </div>
        </Card>
      ) : (
        <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
          <ul className="flex min-w-0 flex-col gap-4" aria-label="购物车商品">
            {items.map((item) => {
              const quantityDisabled =
                item.availability === "INACTIVE" ||
                item.availability === "SOLD_OUT";
              const maxQuantity =
                item.product.isActive && item.product.stock > 0
                  ? Math.min(item.product.stock, CART_QUANTITY_MAX)
                  : 0;
              const availabilityMessage = getCartAvailabilityMessage({
                quantity: item.quantity,
                isActive: item.product.isActive,
                stock: item.product.stock,
              });

              return (
                <li key={item.id}>
                  <Card className="gap-0 py-0">
                    <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start">
                      <Link
                        href={`/products/${item.product.slug}`}
                        className="block w-24 shrink-0 overflow-hidden rounded-lg border border-border/60"
                        aria-label={`查看 ${item.product.name}`}
                      >
                        <Image
                          src={item.product.imageUrl}
                          alt={`${item.product.name} 咖啡豆主图`}
                          width={96}
                          height={96}
                          sizes="96px"
                          loading="lazy"
                          unoptimized={isRemoteImageUrl(item.product.imageUrl)}
                          className="aspect-square object-cover"
                        />
                      </Link>

                      <div className="flex min-w-0 flex-1 flex-col gap-2">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h2 className="text-base leading-snug font-medium">
                              <Link
                                href={`/products/${item.product.slug}`}
                                className="hover:underline"
                              >
                                {item.product.name}
                              </Link>
                            </h2>
                            <p className="mt-1 text-sm text-muted-foreground">
                              {item.product.weightGrams}g · 单价{" "}
                              {formatPriceCents(item.product.priceCents)}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-xs text-muted-foreground">小计</p>
                            <p className="text-sm font-medium tabular-nums">
                              {formatPriceCents(item.lineTotalCents)}
                            </p>
                          </div>
                        </div>

                        {availabilityMessage ? (
                          <p role="alert" className="text-sm text-destructive">
                            {availabilityMessage}
                          </p>
                        ) : null}

                        <CartItemControls
                          itemId={item.id}
                          productName={item.product.name}
                          quantity={item.quantity}
                          maxQuantity={maxQuantity}
                          quantityDisabled={quantityDisabled}
                        />
                      </div>
                    </div>
                  </Card>
                </li>
              );
            })}
          </ul>

          <Card className="gap-0 py-0 lg:sticky lg:top-24">
            <div className="flex flex-col gap-4 p-5">
              <h2 className="font-heading text-lg text-primary">订单摘要</h2>
              <dl className="flex flex-col gap-2 text-sm">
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
                演示项目：全场包邮、无税，不接真实支付。
              </p>
              {canCheckout ? (
                <Button asChild size="lg">
                  <Link href="/checkout">去结算</Link>
                </Button>
              ) : (
                <>
                  <Button type="button" size="lg" disabled>
                    去结算
                  </Button>
                  <p role="note" className="text-sm text-destructive">
                    购物车中有商品库存不足、售罄或已下架，请调整数量或删除后再结算。
                  </p>
                </>
              )}
            </div>
          </Card>
        </div>
      )}
    </section>
  );
}
