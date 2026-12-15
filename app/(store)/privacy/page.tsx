import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "隐私与演示说明",
  description:
    "Mini Mall Coffee 是学习演示项目：说明信息收集范围、不收集支付卡信息，以及数据可能被重置。",
};

const sections = [
  {
    id: "demo",
    heading: "这是一个学习演示项目",
    body: [
      "Mini Mall Coffee 仅用于学习与作品展示，不是真实运营的商店，不承接真实订单，也不提供真实配送或售后服务。",
      "站内展示的商品、库存、订单与后台数据都是演示数据。",
    ],
  },
  {
    id: "data",
    heading: "我们收集哪些信息",
    body: [
      "注册时收集昵称、邮箱与密码（密码仅以不可逆哈希保存）。",
      "下单演示订单时收集收货人姓名、手机号与收货地址，仅用于生成和展示演示订单。",
      "不会把这些信息用于营销，也不会出售或提供给第三方。",
    ],
  },
  {
    id: "payment",
    heading: "不收集支付卡信息",
    body: [
      "本站不接入真实支付渠道，也不会要求或收集任何银行卡号、有效期、安全码等支付卡信息。",
      "结算流程只是演示性的模拟确认。",
    ],
  },
  {
    id: "reset",
    heading: "数据可能被重置",
    body: [
      "为了演示与测试，数据库中的账号、订单等数据可能被清空或重置，请不要填写真实敏感信息，也不要复用其他网站的重要密码。",
      "页面中的联系方式 hello@minimall.example 是虚构邮箱，仅作展示。",
    ],
  },
] as const;

export default function PrivacyPage() {
  return (
    <section className="mx-auto w-full max-w-6xl px-gutter py-section">
      <div className="max-w-2xl">
        <p className="text-xs tracking-[0.2em] text-muted-foreground">
          PRIVACY &amp; DEMO NOTICE
        </p>
        <h1 className="mt-2 text-3xl text-primary sm:text-4xl">
          隐私与演示说明
        </h1>
        <p className="mt-4 text-base leading-8 text-muted-foreground">
          开始使用前，请先了解这个演示项目如何处理信息。
        </p>
      </div>

      <div className="mt-10 max-w-2xl space-y-8">
        {sections.map((section) => (
          <section key={section.id} aria-labelledby={section.id}>
            <h2 id={section.id} className="text-xl text-primary">
              {section.heading}
            </h2>
            <div className="mt-3 space-y-3 text-base leading-8 text-muted-foreground">
              {section.body.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>
          </section>
        ))}
      </div>

      <Button asChild variant="outline" className="mt-10">
        <Link href="/products">
          去逛逛咖啡豆
          <ArrowRight aria-hidden="true" />
        </Link>
      </Button>
    </section>
  );
}
