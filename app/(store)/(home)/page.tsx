import Link from "next/link";
import { ArrowRight, Leaf, Package, Snowflake } from "lucide-react";
import { ProductCard } from "@/components/store/product-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { prisma } from "@/lib/db";

// 首页读取实时商品数据；同时避免在无数据库的 CI 构建阶段执行查询。
export const dynamic = "force-dynamic";

const highlights = [
  {
    icon: Leaf,
    title: "单一产区",
    description: "每款豆子只来自一个产区，风味线索更清晰。",
  },
  {
    icon: Snowflake,
    title: "新鲜烘焙",
    description: "小批量烘焙，保留花香、果酸与甜感。",
  },
  {
    icon: Package,
    title: "小份尝鲜",
    description: "统一 200g 规格，适合手冲入门与日常换豆。",
  },
] as const;

export default async function HomePage() {
  const featuredProducts = await prisma.product.findMany({
    where: { isActive: true, isFeatured: true },
    // 按最近更新时间倒序，确保后台新设为精选（或最近编辑）的商品优先展示。
    // 说明：库存变动也会刷新 updatedAt；如后续需要独立置顶顺序，再评估新增字段。
    orderBy: [{ updatedAt: "desc" }, { slug: "asc" }],
    take: 4,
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

  return (
    <>
      <section className="mx-auto flex w-full max-w-6xl flex-col items-start gap-6 px-gutter py-section">
        <Badge variant="outline" className="tracking-[0.2em]">
          MINI MALL COFFEE
        </Badge>

        <h1 className="max-w-2xl text-4xl leading-tight text-primary sm:text-5xl">
          少量、精选，
          <br />
          把产地的风味装进一包豆子里。
        </h1>

        <p className="max-w-xl text-base leading-8 text-muted-foreground sm:text-lg">
          从 12 款小份咖啡豆开始，找到属于你的浅烘花果香，或深烘巧克力调。
        </p>

        <div className="flex flex-wrap gap-3">
          <Button asChild size="lg">
            <Link href="/products">
              浏览咖啡豆
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/about">了解品牌</Link>
          </Button>
        </div>
      </section>

      <section
        aria-labelledby="featured-heading"
        className="border-t border-border/60 bg-card/40"
      >
        <div className="mx-auto w-full max-w-6xl px-gutter py-section">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs tracking-[0.2em] text-muted-foreground">
                CURATED SELECTION
              </p>
              <h2
                id="featured-heading"
                className="mt-2 text-2xl text-primary sm:text-3xl"
              >
                精选咖啡豆
              </h2>
            </div>
            <Link
              href="/products"
              className="inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              查看全部商品
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>

          {featuredProducts.length > 0 ? (
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {featuredProducts.map((product, index) => (
                <ProductCard
                  key={product.slug}
                  product={product}
                  priority={index === 0}
                />
              ))}
            </div>
          ) : (
            <div className="mt-8 rounded-xl border border-dashed border-border px-6 py-12 text-center">
              <p className="text-muted-foreground">
                精选商品正在整理中，先去逛逛全部咖啡豆吧。
              </p>
              <Button asChild variant="outline" className="mt-4">
                <Link href="/products">查看全部商品</Link>
              </Button>
            </div>
          )}
        </div>
      </section>

      <section className="border-y border-border/60">
        <div className="mx-auto grid w-full max-w-6xl gap-4 px-gutter py-12 sm:grid-cols-3">
          {highlights.map((item) => (
            <Card key={item.title} size="sm">
              <CardHeader>
                <div className="mb-1 flex size-9 items-center justify-center rounded-full bg-secondary text-primary">
                  <item.icon className="size-4" aria-hidden="true" />
                </div>
                <CardTitle>{item.title}</CardTitle>
                <CardDescription>{item.description}</CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
      </section>

      <section
        aria-labelledby="story-heading"
        className="mx-auto w-full max-w-6xl px-gutter py-section"
      >
        <div className="max-w-2xl">
          <p className="text-xs tracking-[0.2em] text-muted-foreground">
            OUR STORY
          </p>
          <h2
            id="story-heading"
            className="mt-2 text-2xl text-primary sm:text-3xl"
          >
            少量、精选，把产地故事装进杯子
          </h2>
          <div className="mt-5 space-y-4 text-base leading-8 text-muted-foreground">
            <p>
              Mini Mall Coffee
              是一家只卖精品咖啡豆的小店。我们不追求堆满货架，而是从埃塞俄比亚、哥伦比亚、危地马拉与云南的产区里，挑出 12
              款值得慢慢喝的小份咖啡豆。
            </p>
            <p>
              每一款豆子都标明产区、处理法、烘焙度与风味线索，统一 200g
              小包装，方便你在手冲与日常之间轻松换豆、找到自己喜欢的味道。
            </p>
          </div>
          <Button asChild variant="outline" className="mt-6">
            <Link href="/products">
              开始挑选
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </section>
    </>
  );
}
