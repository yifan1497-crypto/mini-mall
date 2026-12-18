import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ArrowLeft } from "lucide-react";
import { AddToCartForm } from "@/components/store/add-to-cart-form";
import { Badge } from "@/components/ui/badge";
import { PROCESS_LABELS, ROAST_LABELS } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { isRemoteImageUrl } from "@/lib/images";
import { formatPriceCents } from "@/lib/money";
import { getMaxQuantity, getStockLabel, getStockStatus } from "@/lib/stock";

// 详情读取实时商品数据；同时避免在无数据库的 CI 构建阶段执行查询。
export const dynamic = "force-dynamic";

const getProductBySlug = cache(async (slug: string) => {
  return prisma.product.findFirst({
    where: { slug, isActive: true },
    select: {
      slug: true,
      name: true,
      description: true,
      origin: true,
      process: true,
      roast: true,
      flavorTags: true,
      weightGrams: true,
      priceCents: true,
      stock: true,
      imageUrl: true,
      isFeatured: true,
    },
  });
});

type ProductDetailPageProps = PageProps<"/products/[slug]">;

export async function generateMetadata({
  params,
}: ProductDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);

  if (!product) {
    return { title: "商品未找到" };
  }

  return {
    title: product.name,
    description: product.description,
  };
}

export default async function ProductDetailPage({
  params,
}: ProductDetailPageProps) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);

  if (!product) {
    notFound();
  }

  const stockStatus = getStockStatus(product.stock);
  const soldOut = stockStatus === "SOLD_OUT";
  const maxQuantity = getMaxQuantity(product.stock);
  const stockBadgeVariant = soldOut
    ? "destructive"
    : stockStatus === "LOW_STOCK"
      ? "secondary"
      : "outline";

  return (
    <article className="mx-auto w-full max-w-6xl px-gutter py-section">
      <nav aria-label="返回商品列表" className="mb-6">
        <Link
          href="/products"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          返回全部咖啡豆
        </Link>
      </nav>

      <div className="grid gap-8 md:grid-cols-2 md:gap-10 lg:gap-14">
        <div className="overflow-hidden rounded-xl border border-border/70 bg-card">
          <Image
            src={product.imageUrl}
            alt={`${product.name} 咖啡豆主图`}
            width={800}
            height={800}
            sizes="(min-width: 1152px) 540px, (min-width: 768px) 50vw, 100vw"
            loading="eager"
            fetchPriority="high"
            unoptimized={isRemoteImageUrl(product.imageUrl)}
            className="aspect-square w-full object-cover"
          />
        </div>

        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center gap-2">
            {product.isFeatured ? (
              <Badge variant="secondary">精选</Badge>
            ) : null}
            <Badge variant={stockBadgeVariant} className="font-normal">
              {getStockLabel(product.stock)}
            </Badge>
          </div>

          <div>
            <h1 className="text-3xl leading-tight text-primary sm:text-4xl">
              {product.name}
            </h1>
            <p className="mt-3 text-2xl font-medium text-primary tabular-nums">
              {formatPriceCents(product.priceCents)}
            </p>
          </div>

          <p className="text-base leading-8 text-muted-foreground">
            {product.description}
          </p>

          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-y border-border/60 py-5 text-sm">
            <div>
              <dt className="text-muted-foreground">产区</dt>
              <dd className="mt-1">{product.origin}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">处理法</dt>
              <dd className="mt-1">{PROCESS_LABELS[product.process]}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">烘焙度</dt>
              <dd className="mt-1">{ROAST_LABELS[product.roast]}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">规格</dt>
              <dd className="mt-1">{product.weightGrams}g</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-muted-foreground">风味</dt>
              <dd className="mt-2 flex flex-wrap gap-2">
                {product.flavorTags.map((tag) => (
                  <Badge
                    key={tag}
                    variant="outline"
                    className="font-normal"
                  >
                    {tag}
                  </Badge>
                ))}
              </dd>
            </div>
          </dl>

          <AddToCartForm
            slug={product.slug}
            maxQuantity={maxQuantity}
            soldOut={soldOut}
          />
        </div>
      </div>
    </article>
  );
}
