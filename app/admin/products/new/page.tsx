import type { Metadata } from "next";
import { ProductForm } from "@/components/admin/product-form";
import { getDefaultProductFormValues } from "@/lib/admin-product-form";
import { requireAdmin } from "@/lib/auth-guards";
import { SEED_PRODUCTS } from "@/lib/seed-products";

export const metadata: Metadata = {
  title: "新增商品",
};

const imageOptions = Array.from(
  new Set(SEED_PRODUCTS.map((product) => product.imageUrl)),
);

export default async function AdminNewProductPage() {
  await requireAdmin();

  return (
    <section
      aria-labelledby="admin-new-product-heading"
      className="mx-auto w-full max-w-3xl px-5 py-8 sm:px-8"
    >
      <p className="text-xs tracking-[0.2em] text-muted-foreground">PRODUCTS</p>
      <h1
        id="admin-new-product-heading"
        className="mt-2 text-2xl text-primary sm:text-3xl"
      >
        新增商品
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
        填写商品信息与库存，保存后顾客端会立即读取最新数据。
      </p>

      <ProductForm
        mode="create"
        initialValues={getDefaultProductFormValues()}
        imageOptions={imageOptions}
      />
    </section>
  );
}
