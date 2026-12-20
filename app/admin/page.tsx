import type { Metadata } from "next";
import {
  BarChart3,
  Package,
  ReceiptText,
  Truck,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import {
  getAdminDashboardStats,
  LOW_STOCK_THRESHOLD,
} from "@/lib/admin-dashboard";
import { requireAdmin } from "@/lib/auth-guards";
import { formatPriceCents } from "@/lib/money";

export const metadata: Metadata = {
  title: "看板",
};

export default async function AdminDashboardPage() {
  await requireAdmin();
  const stats = await getAdminDashboardStats();

  const cards = [
    {
      title: "累计订单数",
      value: String(stats.totalOrders),
      description: "不含已取消订单",
      icon: ReceiptText,
      testId: "dashboard-total-orders",
    },
    {
      title: "模拟销售额",
      value: formatPriceCents(stats.totalSalesCents),
      description: "累计 · 不含已取消订单",
      icon: BarChart3,
      testId: "dashboard-total-sales",
    },
    {
      title: "待发货订单数",
      value: String(stats.pendingOrders),
      description: "当前等待发货的订单",
      icon: Truck,
      testId: "dashboard-pending-orders",
    },
    {
      title: "低库存商品数",
      value: String(stats.lowStockProducts),
      description: `全部商品中库存 ≤ ${LOW_STOCK_THRESHOLD} 的数量`,
      icon: Package,
      testId: "dashboard-low-stock",
    },
  ] as const;

  return (
    <section
      aria-labelledby="admin-dashboard-heading"
      className="mx-auto w-full max-w-5xl px-5 py-8 sm:px-8"
    >
      <p className="text-xs tracking-[0.2em] text-muted-foreground">
        OVERVIEW
      </p>
      <h1
        id="admin-dashboard-heading"
        className="mt-2 text-2xl text-primary sm:text-3xl"
      >
        后台管理
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
        经营数据概览：数据在页面打开时实时加载。模拟销售额与累计订单数均不含已取消订单。
      </p>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => (
          <Card key={card.title} className="gap-0 p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-medium text-muted-foreground">
                {card.title}
              </h2>
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
                <card.icon className="size-4" aria-hidden="true" />
              </span>
            </div>
            <p
              data-testid={card.testId}
              className="mt-3 font-heading text-3xl text-primary tabular-nums"
            >
              {card.value}
            </p>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              {card.description}
            </p>
          </Card>
        ))}
      </div>
    </section>
  );
}
