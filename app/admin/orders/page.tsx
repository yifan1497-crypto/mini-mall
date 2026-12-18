import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth-guards";

export const metadata: Metadata = {
  title: "订单管理",
};

export default async function AdminOrdersPage() {
  await requireAdmin();

  return (
    <section
      aria-labelledby="admin-orders-heading"
      className="mx-auto w-full max-w-5xl px-5 py-8 sm:px-8"
    >
      <p className="text-xs tracking-[0.2em] text-muted-foreground">ORDERS</p>
      <h1
        id="admin-orders-heading"
        className="mt-2 text-2xl text-primary sm:text-3xl"
      >
        订单管理
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
        订单列表、详情、状态流转与取消回补功能将在 M5-05 至 M5-07 接入。
      </p>
    </section>
  );
}
