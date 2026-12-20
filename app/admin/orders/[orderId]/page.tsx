import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { OrderStatusActions } from "@/components/admin/order-status-actions";
import { OrderDetails } from "@/components/store/order-details";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { requireAdmin } from "@/lib/auth-guards";
import {
  getNextOrderStatus,
  getOrderStatusLabel,
  getOrderStatusSavedNotice,
} from "@/lib/orders";
import { getAdminOrderDetail } from "@/lib/order-queries";

export const metadata: Metadata = {
  title: "订单详情",
};

export default async function AdminOrderDetailPage({
  params,
  searchParams,
}: PageProps<"/admin/orders/[orderId]">) {
  await requireAdmin();
  const { orderId } = await params;
  const rawSearchParams = await searchParams;
  const savedRaw = rawSearchParams.saved;
  const savedNotice = getOrderStatusSavedNotice(
    Array.isArray(savedRaw) ? savedRaw[0] : savedRaw,
  );
  const order = await getAdminOrderDetail(orderId);

  if (!order) {
    notFound();
  }

  const nextStatus = getNextOrderStatus(order.status);
  const canCancel = order.status === "PENDING_SHIPMENT";

  return (
    <section
      aria-labelledby="admin-order-detail-heading"
      className="mx-auto w-full max-w-4xl px-5 py-8 sm:px-8"
    >
      <div>
        <Link
          href="/admin/orders"
          className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          ← 返回订单列表
        </Link>
        <p className="mt-4 text-xs tracking-[0.2em] text-muted-foreground">
          ORDER DETAIL
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1
            id="admin-order-detail-heading"
            className="text-2xl text-primary sm:text-3xl"
          >
            订单详情
          </h1>
          <Badge
            variant={
              order.status === "PENDING_SHIPMENT" ? "secondary" : "outline"
            }
          >
            {getOrderStatusLabel(order.status)}
          </Badge>
        </div>
        <p className="mt-3 text-sm text-muted-foreground">
          订单号{" "}
          <span
            data-testid="admin-order-number"
            className="font-medium text-foreground tabular-nums"
          >
            {order.orderNo}
          </span>
        </p>
      </div>

      {savedNotice ? (
        <p
          role="status"
          className="mt-4 rounded-lg border border-border bg-secondary/60 px-4 py-2.5 text-sm text-secondary-foreground"
        >
          {savedNotice}
        </p>
      ) : null}

      <Card className="mt-6 gap-0 py-0">
        <div className="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
          <div>
            <h2 className="font-heading text-lg text-primary">订单处理</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {nextStatus && canCancel
                ? `当前状态：${getOrderStatusLabel(order.status)}。可标记为已发货，或取消订单并回补库存；操作前需二次确认。`
                : nextStatus
                  ? `当前状态：${getOrderStatusLabel(order.status)}。状态只能向前推进，操作前需二次确认。`
                  : `当前状态：${getOrderStatusLabel(order.status)}，无可执行的状态操作。`}
            </p>
          </div>
          <OrderStatusActions
            orderId={order.id}
            orderNo={order.orderNo}
            nextStatus={nextStatus}
            canCancel={canCancel}
          />
        </div>
      </Card>

      <Card className="mt-6 gap-0 py-0">
        <div className="p-5 sm:p-6">
          <h2 className="font-heading text-lg text-primary">顾客信息</h2>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted-foreground">顾客邮箱</dt>
              <dd
                data-testid="admin-order-customer-email"
                className="mt-0.5 break-all font-medium"
              >
                {order.user.email}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">顾客昵称</dt>
              <dd className="mt-0.5 font-medium">{order.user.name}</dd>
            </div>
          </dl>
        </div>
      </Card>

      <div className="mt-6">
        <OrderDetails order={order} />
      </div>

      <div className="mt-8">
        <Button asChild variant="outline">
          <Link href="/admin/orders">返回订单列表</Link>
        </Button>
      </div>
    </section>
  );
}
