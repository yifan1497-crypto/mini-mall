import Image from "next/image";
import { Card } from "@/components/ui/card";
import { isRemoteImageUrl } from "@/lib/images";
import { formatPriceCents } from "@/lib/money";
import {
  formatOrderDateTime,
  getOrderStatusLabel,
  getPaymentMethodLabel,
} from "@/lib/orders";

export type OrderDetailsData = {
  orderNo: string;
  status: string;
  recipientName: string;
  recipientPhone: string;
  address: string;
  subtotalCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  paymentMethod: string;
  createdAt: Date;
  items: Array<{
    id: string;
    productName: string;
    productSpec: string;
    unitPriceCents: number;
    imageUrl: string;
    quantity: number;
    lineTotalCents: number;
  }>;
};

/** 订单商品快照、金额、收货信息与订单信息（成功页与订单详情页共用）。 */
export function OrderDetails({ order }: { order: OrderDetailsData }) {
  return (
    <>
      <Card className="gap-0 py-0">
        <div className="p-5 sm:p-6">
          <h2 className="font-heading text-xl text-primary">商品摘要</h2>
          <ul
            aria-label="订单商品"
            className="mt-4 flex flex-col divide-y divide-border/70"
          >
            {order.items.map((item) => (
              <li
                key={item.id}
                className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"
              >
                <Image
                  src={item.imageUrl}
                  alt={`${item.productName} 咖啡豆主图`}
                  width={64}
                  height={64}
                  sizes="64px"
                  loading="lazy"
                  unoptimized={isRemoteImageUrl(item.imageUrl)}
                  className="aspect-square shrink-0 rounded-lg border border-border/60 object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm leading-snug font-medium">
                    {item.productName}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {item.productSpec} · {formatPriceCents(item.unitPriceCents)}{" "}
                    × {item.quantity}
                  </p>
                </div>
                <p className="shrink-0 text-sm tabular-nums">
                  {formatPriceCents(item.lineTotalCents)}
                </p>
              </li>
            ))}
          </ul>

          <dl className="mt-5 flex flex-col gap-2 border-t border-border/70 pt-4 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">商品小计</dt>
              <dd className="tabular-nums">
                {formatPriceCents(order.subtotalCents)}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">运费</dt>
              <dd className="tabular-nums">
                {formatPriceCents(order.shippingCents)}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">税费</dt>
              <dd className="tabular-nums">
                {formatPriceCents(order.taxCents)}
              </dd>
            </div>
            <div className="mt-2 flex justify-between gap-4 border-t border-border/70 pt-3 text-base font-medium">
              <dt>应付总额</dt>
              <dd className="tabular-nums">
                {formatPriceCents(order.totalCents)}
              </dd>
            </div>
          </dl>
          <p className="mt-3 text-xs leading-5 text-muted-foreground">
            全场包邮、无税；演示项目不接真实支付，不收集支付卡信息。
          </p>
        </div>
      </Card>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Card className="gap-0 py-0">
          <div className="p-5 sm:p-6">
            <h2 className="font-heading text-lg text-primary">收货信息</h2>
            <dl className="mt-4 flex flex-col gap-3 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">收货人</dt>
                <dd className="mt-0.5 font-medium">{order.recipientName}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">手机号</dt>
                <dd className="mt-0.5 tabular-nums">{order.recipientPhone}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">收货地址</dt>
                <dd className="mt-0.5 leading-6 break-words">{order.address}</dd>
              </div>
            </dl>
          </div>
        </Card>

        <Card className="gap-0 py-0">
          <div className="p-5 sm:p-6">
            <h2 className="font-heading text-lg text-primary">订单信息</h2>
            <dl className="mt-4 flex flex-col gap-3 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">订单状态</dt>
                <dd className="mt-0.5 font-medium">
                  {getOrderStatusLabel(order.status)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">支付方式</dt>
                <dd className="mt-0.5">
                  {getPaymentMethodLabel(order.paymentMethod)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">下单时间</dt>
                <dd className="mt-0.5 tabular-nums">
                  {formatOrderDateTime(order.createdAt)}
                </dd>
              </div>
            </dl>
          </div>
        </Card>
      </div>
    </>
  );
}
