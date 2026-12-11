import Link from "next/link";
import { ArrowRight, Leaf, Package, Snowflake } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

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

export default function HomePage() {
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

      <section className="border-y border-border/60 bg-card/50">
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
    </>
  );
}
