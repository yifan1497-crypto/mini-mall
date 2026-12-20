import type { Metadata } from "next";
import Link from "next/link";
import { ProductCard } from "@/components/store/product-card";
import { ProductFiltersForm } from "@/components/store/product-filters";
import { Button } from "@/components/ui/button";
import { prisma } from "@/lib/db";
import {
  collectOriginOptions,
  filterProducts,
  hasActiveFilters,
  parseProductFilters,
} from "@/lib/filters";

// 列表读取实时商品数据；同时避免在无数据库的 CI 构建阶段执行查询。
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "全部咖啡豆",
};

export default async function ProductsPage({
  searchParams,
}: PageProps<"/products">) {
  const activeProducts = await prisma.product.findMany({
    where: { isActive: true },
    orderBy: [{ createdAt: "asc" }, { slug: "asc" }],
    select: {
      slug: true,
      name: true,
      origin: true,
      roast: true,
      flavorTags: true,
      priceCents: true,
      stock: true,
      imageUrl: true,
    },
  });

  // 产区选项跟随当前上架商品动态派生，后台新增产区后无需改动代码。
  const originOptions = collectOriginOptions(activeProducts);
  const filters = parseProductFilters(
    await searchParams,
    originOptions,
  );
  const isFiltered = hasActiveFilters(filters);

  // 商品量很小（MVP 12 款）；在纯函数中过滤便于覆盖风味标签的大小写不敏感匹配与组合逻辑。
  const products = filterProducts(activeProducts, filters);

  // 筛选条件变化（含清除）时重新挂载非受控表单，确保输入框与选中态同步 URL。
  const filtersKey = JSON.stringify(filters);

  return (
    <section className="mx-auto w-full max-w-6xl px-gutter py-section">
      <header className="max-w-2xl">
        <p className="text-xs tracking-[0.2em] text-muted-foreground">
          ALL COFFEE
        </p>
        <h1 className="mt-2 text-3xl text-primary sm:text-4xl">全部咖啡豆</h1>
        <p className="mt-3 text-base leading-8 text-muted-foreground">
          {isFiltered
            ? `共找到 ${products.length} 款符合条件的咖啡豆。`
            : `共 ${products.length} 款咖啡豆，统一 200g 小份包装。`}
        </p>
      </header>

      <ProductFiltersForm
        key={filtersKey}
        filters={filters}
        originOptions={originOptions}
      />

      {products.length > 0 ? (
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {products.map((product, index) => (
            <ProductCard
              key={product.slug}
              product={product}
              headingLevel={2}
              priority={index === 0}
            />
          ))}
        </div>
      ) : isFiltered ? (
        <div className="mt-8 rounded-xl border border-dashed border-border px-6 py-12 text-center">
          <p className="text-muted-foreground">没有找到符合条件的咖啡豆。</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {filters.q
              ? `没有找到与“${filters.q}”匹配的咖啡豆，试试更换关键词。`
              : "没有找到符合所选筛选条件的咖啡豆，试试放宽筛选条件。"}
          </p>
          <Button asChild variant="outline" className="mt-4">
            <Link href="/products">清除全部筛选</Link>
          </Button>
        </div>
      ) : (
        <div className="mt-8 rounded-xl border border-dashed border-border px-6 py-12 text-center">
          <p className="text-muted-foreground">暂时没有上架的商品。</p>
          <Button asChild variant="outline" className="mt-4">
            <Link href="/">返回首页</Link>
          </Button>
        </div>
      )}
    </section>
  );
}
