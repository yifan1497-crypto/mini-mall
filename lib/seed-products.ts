/**
 * M1-01 演示商品种子数据（纯数据，便于单测校验覆盖范围）。
 * 通过 prisma/seed.ts 按 slug 幂等 upsert 写入数据库。
 */
export type SeedProduct = {
  slug: string;
  name: string;
  origin: string;
  process: "WASHED" | "NATURAL" | "HONEY";
  roast: "LIGHT" | "MEDIUM" | "DARK";
  flavorTags: string[];
  weightGrams: number;
  priceCents: number;
  stock: number;
  description: string;
  imageUrl: string;
  isActive: boolean;
  isFeatured: boolean;
};

export const SEED_PRODUCTS: SeedProduct[] = [
  {
    slug: "ethiopia-yirgacheffe-washed",
    name: "埃塞俄比亚 耶加雪菲 水洗",
    origin: "埃塞俄比亚",
    process: "WASHED",
    roast: "LIGHT",
    flavorTags: ["茉莉花", "柑橘", "红茶"],
    weightGrams: 200,
    priceCents: 5800,
    stock: 24,
    description:
      "来自埃塞俄比亚耶加雪菲高海拔产区，传统水洗处理。入口是明亮的柑橘酸质与茉莉花香，尾韵如红茶般干净悠长。",
    imageUrl: "/images/products/ethiopia-yirgacheffe-washed.webp",
    isActive: true,
    isFeatured: true,
  },
  {
    slug: "ethiopia-guji-natural",
    name: "埃塞俄比亚 古吉 罕贝拉 日晒",
    origin: "埃塞俄比亚",
    process: "NATURAL",
    roast: "LIGHT",
    flavorTags: ["莓果", "桃子", "蜂蜜"],
    weightGrams: 200,
    priceCents: 7800,
    stock: 18,
    description:
      "古吉产区罕贝拉子产区的成熟樱桃，整果日晒。饱满的莓果与桃子甜香，伴随蜂蜜般的圆润余韵。",
    imageUrl: "/images/products/ethiopia-guji-natural.webp",
    isActive: true,
    isFeatured: false,
  },
  {
    slug: "ethiopia-sidamo-honey",
    name: "埃塞俄比亚 西达摩 蜜处理",
    origin: "埃塞俄比亚",
    process: "HONEY",
    roast: "MEDIUM",
    flavorTags: ["红糖", "柑橘", "乌龙茶"],
    weightGrams: 200,
    priceCents: 6800,
    stock: 3,
    description:
      "西达摩山地的果实经蜜处理保留部分果胶，甜感更厚实。红糖与柑橘交织，收尾带一点乌龙茶的清香。",
    imageUrl: "/images/products/ethiopia-sidamo-honey.webp",
    isActive: true,
    isFeatured: false,
  },
  {
    slug: "ethiopia-harar-natural",
    name: "埃塞俄比亚 哈拉尔 日晒",
    origin: "埃塞俄比亚",
    process: "NATURAL",
    roast: "DARK",
    flavorTags: ["蓝莓", "黑巧克力", "香料"],
    weightGrams: 200,
    priceCents: 10800,
    stock: 12,
    description:
      "哈拉尔古老的日晒传统，让果实风味在阳光下慢慢浓缩。蓝莓果酱与黑巧克力的浓郁中，透出微妙的香料气息。",
    imageUrl: "/images/products/ethiopia-harar-natural.webp",
    isActive: true,
    isFeatured: false,
  },
  {
    slug: "colombia-huila-washed",
    name: "哥伦比亚 慧兰 水洗",
    origin: "哥伦比亚",
    process: "WASHED",
    roast: "MEDIUM",
    flavorTags: ["焦糖", "坚果", "柑橘"],
    weightGrams: 200,
    priceCents: 8800,
    stock: 30,
    description:
      "哥伦比亚慧兰经典产区，小农精挑后水洗处理。平衡的焦糖甜感与坚果香，尾段保留一丝清爽柑橘酸。",
    imageUrl: "/images/products/colombia-huila-washed.webp",
    isActive: true,
    isFeatured: true,
  },
  {
    slug: "colombia-cauca-washed",
    name: "哥伦比亚 考卡 水洗",
    origin: "哥伦比亚",
    process: "WASHED",
    roast: "LIGHT",
    flavorTags: ["柠檬", "茉莉花", "蜂蜜"],
    weightGrams: 200,
    priceCents: 9800,
    stock: 6,
    description:
      "考卡高地的清晨薄雾孕育出明亮的花果调。柠檬与茉莉花的轻盈香气，落口是柔和的蜂蜜甜。",
    imageUrl: "/images/products/colombia-cauca-washed.webp",
    isActive: true,
    isFeatured: false,
  },
  {
    slug: "colombia-narino-natural",
    name: "哥伦比亚 娜玲珑 日晒",
    origin: "哥伦比亚",
    process: "NATURAL",
    roast: "DARK",
    flavorTags: ["李子", "黑巧克力", "香草"],
    weightGrams: 200,
    priceCents: 12800,
    stock: 0,
    description:
      "娜玲珑产区采用小批量日晒，成熟李子与黑巧克力的厚实风味，带出一点香草般的甜美尾韵。",
    imageUrl: "/images/products/colombia-narino-natural.webp",
    isActive: true,
    isFeatured: false,
  },
  {
    slug: "guatemala-antigua-washed",
    name: "危地马拉 安提瓜 水洗",
    origin: "危地马拉",
    process: "WASHED",
    roast: "MEDIUM",
    flavorTags: ["可可", "烤坚果", "奶油"],
    weightGrams: 200,
    priceCents: 4900,
    stock: 15,
    description:
      "安提瓜火山土壤与昼夜温差造就扎实醇厚度。可可与烤坚果的温暖风味，质地如奶油般顺滑。",
    imageUrl: "/images/products/guatemala-antigua-washed.webp",
    isActive: true,
    isFeatured: false,
  },
  {
    slug: "guatemala-huehuetenango-honey",
    name: "危地马拉 薇薇特南果 蜜处理",
    origin: "危地马拉",
    process: "HONEY",
    roast: "DARK",
    flavorTags: ["黑糖", "热带水果", "香料"],
    weightGrams: 200,
    priceCents: 16800,
    stock: 8,
    description:
      "薇薇特南果高海拔慢熟果实，蜜处理放大甜感。黑糖与热带水果的饱满层次，尾韵萦绕温暖香料。",
    imageUrl: "/images/products/guatemala-huehuetenango-honey.webp",
    isActive: true,
    isFeatured: true,
  },
  {
    slug: "yunnan-baoshan-honey",
    name: "云南 保山 蜜处理",
    origin: "云南",
    process: "HONEY",
    roast: "LIGHT",
    flavorTags: ["荔枝", "蜂蜜", "红茶"],
    weightGrams: 200,
    priceCents: 3900,
    stock: 40,
    description:
      "云南保山高黎贡山麓，小农蜜处理咖啡豆。荔枝般的清甜与蜂蜜香气，尾韵像一杯温润的红茶。",
    imageUrl: "/images/products/yunnan-baoshan-honey.webp",
    isActive: true,
    isFeatured: true,
  },
  {
    slug: "yunnan-puer-natural",
    name: "云南 普洱 日晒",
    origin: "云南",
    process: "NATURAL",
    roast: "MEDIUM",
    flavorTags: ["莓果", "焦糖", "奶油"],
    weightGrams: 200,
    priceCents: 5900,
    stock: 5,
    description:
      "普洱产区充足的日照让果实充分成熟，日晒带来圆润甜感。莓果、焦糖与奶油般的顺滑口感。",
    imageUrl: "/images/products/yunnan-puer-natural.webp",
    isActive: true,
    isFeatured: false,
  },
  {
    slug: "yunnan-lincang-washed",
    name: "云南 临沧 水洗",
    origin: "云南",
    process: "WASHED",
    roast: "DARK",
    flavorTags: ["黑巧克力", "烟熏", "焦糖"],
    weightGrams: 200,
    priceCents: 11800,
    stock: 22,
    description:
      "临沧高海拔水洗豆，深烘焙赋予沉稳的骨架。黑巧克力与淡淡烟熏气息，尾韵是绵长的焦糖甜。",
    imageUrl: "/images/products/yunnan-lincang-washed.webp",
    isActive: true,
    isFeatured: false,
  },
];

/**
 * 种子商品的 upsert 参数：只补齐缺失商品，不覆盖已有商品。
 * 已有商品的库存、价格、简介与上下架/精选状态可能已被管理员或订单修改，
 * 重复执行 seed 不得重置这些字段（update 保持为空对象）。
 */
export function buildSeedProductUpsert(product: SeedProduct) {
  return {
    where: { slug: product.slug },
    create: product,
    update: {},
  };
}
