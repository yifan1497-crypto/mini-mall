import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth-guards";

export const metadata: Metadata = {
  title: "新增商品",
};

export default async function AdminNewProductPage() {
  await requireAdmin();

  return (
    <section
      aria-labelledby="admin-new-product-heading"
      className="mx-auto w-full max-w-5xl px-5 py-8 sm:px-8"
    >
      <p className="text-xs tracking-[0.2em] text-muted-foreground">PRODUCTS</p>
      <h1
        id="admin-new-product-heading"
        className="mt-2 text-2xl text-primary sm:text-3xl"
      >
        新增商品
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
        新增商品表单将在 M5-03 接入。
      </p>
      <Button asChild variant="outline" className="mt-6">
        <Link href="/admin/products">返回商品列表</Link>
      </Button>
    </section>
  );
}
