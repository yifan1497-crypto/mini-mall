import Image from "next/image";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ROAST_LABELS, type RoastLevel } from "@/lib/constants";
import { isRemoteImageUrl } from "@/lib/images";
import { formatPriceCents } from "@/lib/money";
import { getStockLabel, getStockStatus } from "@/lib/stock";

export type ProductCardData = {
  slug: string;
  name: string;
  origin: string;
  roast: RoastLevel;
  flavorTags: string[];
  priceCents: number;
  stock: number;
  imageUrl: string;
};

export function ProductCard({
  product,
  headingLevel = 3,
  priority = false,
}: {
  product: ProductCardData;
  headingLevel?: 2 | 3;
  /** 首屏 LCP 候选图片使用 eager + 高优先级加载。 */
  priority?: boolean;
}) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const stockStatus = getStockStatus(product.stock);
  const stockBadgeVariant =
    stockStatus === "SOLD_OUT"
      ? "destructive"
      : stockStatus === "LOW_STOCK"
        ? "secondary"
        : "outline";

  return (
    <article aria-label={product.name} className="h-full">
      <Card className="group relative h-full gap-0 py-0 transition-shadow hover:shadow-md has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-ring">
        <Image
          src={product.imageUrl}
          alt={`${product.name} 咖啡豆主图`}
          width={800}
          height={800}
          sizes="(min-width: 1280px) 270px, (min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : undefined}
          unoptimized={isRemoteImageUrl(product.imageUrl)}
          className="aspect-square w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
        />
        <div className="flex flex-1 flex-col gap-2 p-4">
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>{product.origin}</span>
            <span>{ROAST_LABELS[product.roast]}</span>
          </div>
          <Heading className="text-base leading-snug font-medium">
            <Link
              href={`/products/${product.slug}`}
              className="after:absolute after:inset-0 focus-visible:outline-none"
            >
              {product.name}
            </Link>
          </Heading>
          <p className="text-sm text-muted-foreground">
            {product.flavorTags.join(" · ")}
          </p>
          <div className="mt-auto flex items-center justify-between gap-2 pt-2">
            <p className="font-medium tabular-nums">
              {formatPriceCents(product.priceCents)}
            </p>
            <Badge variant={stockBadgeVariant} className="font-normal">
              {getStockLabel(product.stock)}
            </Badge>
          </div>
        </div>
      </Card>
    </article>
  );
}
