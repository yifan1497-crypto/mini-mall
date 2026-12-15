import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Coffee, HeartHandshake, Package } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = {
  title: "关于",
  description: "了解 Mini Mall Coffee：少量、精选、有产地故事的精品咖啡豆小店。",
};

const values = [
  {
    icon: Coffee,
    title: "单一产区",
    description: "每款豆子只来自一个产区，标明处理法与烘焙度，风味线索清晰。",
  },
  {
    icon: Package,
    title: "小份尝鲜",
    description: "统一 200g 小包装，方便手冲入门与日常换豆，不必一次囤太多。",
  },
  {
    icon: HeartHandshake,
    title: "诚实推荐",
    description: "不夸大功效，只把豆子的产区、风味和适合的冲煮方式讲清楚。",
  },
] as const;

export default function AboutPage() {
  return (
    <>
      <section className="mx-auto w-full max-w-6xl px-gutter py-section">
        <div className="max-w-2xl">
          <p className="text-xs tracking-[0.2em] text-muted-foreground">
            ABOUT US
          </p>
          <h1 className="mt-2 text-3xl text-primary sm:text-4xl">
            关于 Mini Mall Coffee
          </h1>
          <div className="mt-5 space-y-4 text-base leading-8 text-muted-foreground">
            <p>
              Mini Mall Coffee
              是一家只卖精品咖啡豆的小店。我们不追求堆满货架，而是从埃塞俄比亚、哥伦比亚、危地马拉与云南的产区里，挑出
              12 款值得慢慢喝的小份咖啡豆。
            </p>
            <p>
              每一款豆子都标明产区、处理法、烘焙度与风味线索，统一
              200g 小包装，方便你在手冲与日常之间轻松换豆、找到自己喜欢的味道。
            </p>
            <p>
              这是一个学习与作品展示用途的演示项目：页面、购物流程与后台都用于验证真实电商的技术方案，不承接真实销售，也不收取真实付款。
            </p>
          </div>
          <Button asChild className="mt-6">
            <Link href="/products">
              浏览咖啡豆
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </section>

      <section className="border-t border-border/60 bg-card/40">
        <div className="mx-auto w-full max-w-6xl px-gutter py-12">
          <h2 className="text-2xl text-primary">我们坚持的三件小事</h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {values.map((item) => (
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
        </div>
      </section>
    </>
  );
}
