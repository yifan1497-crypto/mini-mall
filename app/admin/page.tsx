import type { Metadata } from "next";
import { BarChart3, Package, ReceiptText, Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { requireAdmin } from "@/lib/auth-guards";

export const metadata: Metadata = {
  title: "看板",
};

const sections = [
  {
    title: "商品管理",
    description: "维护咖啡豆商品、价格与库存，控制上下架。",
    icon: Package,
    status: "M5-02 起实现",
  },
  {
    title: "订单管理",
    description: "查看全部订单并推进发货、完成或取消状态。",
    icon: ReceiptText,
    status: "M5-05 起实现",
  },
  {
    title: "用户列表",
    description: "只读查看用户概况与消费统计。",
    icon: Users,
    status: "M5-08 起实现",
  },
  {
    title: "经营看板",
    description: "汇总订单数、销售额、待发货与低库存数据。",
    icon: BarChart3,
    status: "M5-09 起实现",
  },
] as const;

export default async function AdminDashboardPage() {
  await requireAdmin();

  return (
    <section
      aria-labelledby="admin-dashboard-heading"
      className="mx-auto w-full max-w-5xl px-5 py-8 sm:px-8"
    >
      <p className="text-xs tracking-[0.2em] text-muted-foreground">ADMIN</p>
      <h1
        id="admin-dashboard-heading"
        className="mt-2 text-2xl text-primary sm:text-3xl"
      >
        后台管理
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
        后台骨架已就绪。当前仅管理员可访问，后续任务将逐步接入各管理模块。
      </p>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {sections.map((section) => (
          <Card key={section.title} className="gap-3 p-5">
            <div className="flex items-center gap-3">
              <span className="flex size-9 items-center justify-center rounded-lg bg-secondary text-primary">
                <section.icon className="size-4" aria-hidden="true" />
              </span>
              <h2 className="font-heading text-lg text-primary">
                {section.title}
              </h2>
            </div>
            <p className="text-sm leading-6 text-muted-foreground">
              {section.description}
            </p>
            <p className="text-xs text-muted-foreground">{section.status}</p>
          </Card>
        ))}
      </div>
    </section>
  );
}
