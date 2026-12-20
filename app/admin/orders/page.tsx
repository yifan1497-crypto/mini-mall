import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ADMIN_ORDER_ALL_STATUS_LABEL,
  ADMIN_ORDER_KEYWORD_MAX_LENGTH,
  ADMIN_ORDER_STATUS_FILTERS,
  buildAdminOrdersHref,
  hasActiveAdminOrderFilters,
  parseAdminOrderFilters,
} from "@/lib/admin-orders";
import { requireAdmin } from "@/lib/auth-guards";
import { formatPriceCents } from "@/lib/money";
import { formatOrderDateTime, getOrderStatusLabel } from "@/lib/orders";
import { getAdminOrdersPage } from "@/lib/order-queries";

export const metadata: Metadata = {
  title: "订单管理",
};

const selectClassName =
  "h-11 rounded-lg border border-input bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 sm:h-8 sm:text-sm";

export default async function AdminOrdersPage({
  searchParams,
}: PageProps<"/admin/orders">) {
  await requireAdmin();

  const rawSearchParams = await searchParams;
  const filters = parseAdminOrderFilters(rawSearchParams);
  const { orders, pagination } = await getAdminOrdersPage(filters);
  const hasFilters = hasActiveAdminOrderFilters(filters);

  return (
    <section
      aria-labelledby="admin-orders-heading"
      className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8"
    >
      <div>
        <p className="text-xs tracking-[0.2em] text-muted-foreground">ORDERS</p>
        <h1
          id="admin-orders-heading"
          className="mt-2 text-2xl text-primary sm:text-3xl"
        >
          订单管理
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
          查看全部顾客订单。支持按订单号或顾客邮箱搜索，并按状态与下单日期筛选。
        </p>
      </div>

      <form
        key={`${filters.q}|${filters.status}|${filters.from ?? ""}|${filters.to ?? ""}`}
        method="get"
        action="/admin/orders"
        aria-label="订单筛选"
        className="mt-6 flex flex-col gap-3 rounded-xl border border-border/70 bg-card/60 p-4 sm:flex-row sm:flex-wrap sm:items-end"
      >
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <label htmlFor="admin-order-q" className="text-sm font-medium">
            搜索订单号或顾客邮箱
          </label>
          <Input
            id="admin-order-q"
            type="search"
            name="q"
            defaultValue={filters.q}
            maxLength={ADMIN_ORDER_KEYWORD_MAX_LENGTH}
            placeholder="例如：MM20261218… / user@example.com"
            className="bg-background"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="admin-order-status" className="text-sm font-medium">
            订单状态
          </label>
          <select
            id="admin-order-status"
            name="status"
            defaultValue={filters.status}
            className={selectClassName}
          >
            {ADMIN_ORDER_STATUS_FILTERS.map((status) => (
              <option key={status} value={status}>
                {status === "ALL"
                  ? ADMIN_ORDER_ALL_STATUS_LABEL
                  : getOrderStatusLabel(status)}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="admin-order-from" className="text-sm font-medium">
            开始日期
          </label>
          <Input
            id="admin-order-from"
            type="date"
            name="from"
            defaultValue={filters.from ?? ""}
            className="bg-background"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="admin-order-to" className="text-sm font-medium">
            结束日期
          </label>
          <Input
            id="admin-order-to"
            type="date"
            name="to"
            defaultValue={filters.to ?? ""}
            className="bg-background"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="lg" className="h-11 sm:h-8">
            筛选
          </Button>
          {hasFilters ? (
            <Button
              asChild
              variant="outline"
              size="lg"
              className="h-11 sm:h-8"
            >
              <Link href="/admin/orders">重置</Link>
            </Button>
          ) : null}
        </div>
      </form>

      {orders.length === 0 ? (
        <Card className="mt-5 gap-0 py-0">
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <p className="font-heading text-xl text-primary">
              {hasFilters ? "没有找到符合条件的订单" : "暂无订单"}
            </p>
            <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
              {hasFilters
                ? "试试更换关键词、放宽状态或日期范围。"
                : "顾客下单后，订单会显示在这里。"}
            </p>
            {hasFilters ? (
              <Button asChild variant="outline" className="mt-5">
                <Link href="/admin/orders">重置筛选</Link>
              </Button>
            ) : null}
          </div>
        </Card>
      ) : (
        <>
          <div className="mt-5 rounded-xl border border-border/70 bg-background">
            <Table aria-label="订单列表">
              <TableHeader>
                <TableRow>
                  <TableHead>订单号</TableHead>
                  <TableHead>顾客邮箱</TableHead>
                  <TableHead>金额</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead>下单时间</TableHead>
                  <TableHead>操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.map((order) => (
                  <TableRow key={order.id}>
                    <TableCell className="font-medium whitespace-nowrap tabular-nums">
                      {order.orderNo}
                    </TableCell>
                    <TableCell className="min-w-48 whitespace-normal break-all">
                      {order.user.email}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {formatPriceCents(order.totalCents)}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          order.status === "PENDING_SHIPMENT"
                            ? "secondary"
                            : "outline"
                        }
                      >
                        {getOrderStatusLabel(order.status)}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground tabular-nums">
                      {formatOrderDateTime(order.createdAt)}
                    </TableCell>
                    <TableCell>
                      <Button asChild variant="outline" size="sm">
                        <Link
                          href={`/admin/orders/${order.id}`}
                          aria-label={`查看订单 ${order.orderNo}`}
                        >
                          查看订单
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
            <p>{`共 ${pagination.total} 笔订单，当前显示第 ${pagination.from}-${pagination.to} 笔`}</p>
            {pagination.totalPages > 1 ? (
              <nav aria-label="分页" className="flex items-center gap-2">
                {pagination.page > 1 ? (
                  <Button asChild variant="outline" size="sm">
                    <Link
                      href={buildAdminOrdersHref(filters, pagination.page - 1)}
                      rel="prev"
                    >
                      上一页
                    </Link>
                  </Button>
                ) : (
                  <Button variant="outline" size="sm" disabled>
                    上一页
                  </Button>
                )}
                <span className="tabular-nums">
                  第 {pagination.page} / {pagination.totalPages} 页
                </span>
                {pagination.page < pagination.totalPages ? (
                  <Button asChild variant="outline" size="sm">
                    <Link
                      href={buildAdminOrdersHref(filters, pagination.page + 1)}
                      rel="next"
                    >
                      下一页
                    </Link>
                  </Button>
                ) : (
                  <Button variant="outline" size="sm" disabled>
                    下一页
                  </Button>
                )}
              </nav>
            ) : null}
          </div>
        </>
      )}
    </section>
  );
}
