import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductForm } from "@/components/admin/product-form";
import { productToFormValues } from "@/lib/admin-product-form";
import { getProductForAdminEdit } from "@/lib/admin-product-operations";
import { requireAdmin } from "@/lib/auth-guards";
import { SEED_PRODUCTS } from "@/lib/seed-products";

export const metadata: Metadata = {
  title: "编辑商品",
};

const imageOptions = Array.from(
  new Set(SEED_PRODUCTS.map((product) => product.imageUrl)),
);

export default async function AdminEditProductPage({
  params,
}: PageProps<"/admin/products/[id]/edit">) {
  await requireAdmin();
  const { id } = await params;
  const product = await getProductForAdminEdit(id);

  if (!product) {
    notFound();
  }

  return (
    <section
      aria-labelledby="admin-edit-product-heading"
      className="mx-auto w-full max-w-3xl px-5 py-8 sm:px-8"
    >
      <p className="text-xs tracking-[0.2em] text-muted-foreground">PRODUCTS</p>
      <h1
        id="admin-edit-product-heading"
        className="mt-2 text-2xl text-primary sm:text-3xl"
      >
        编辑商品
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
        正在编辑：{product.name}。修改不会影响历史订单中的商品快照与金额。
      </p>

      <ProductForm
        mode="edit"
        productId={id}
        initialValues={productToFormValues(product)}
        imageOptions={imageOptions}
      />
    </section>
  );
}
