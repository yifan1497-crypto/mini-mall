import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";

/**
 * 关键查询索引检查（M4-05），只连接受守卫的测试分支。
 * 校验查询路径依赖的唯一约束与索引确实已在数据库中创建。
 */
afterAll(async () => {
  await prisma.$disconnect();
});

describe("查询索引检查（M4-05）", () => {
  it("商品、购物车、订单与认证关键索引均存在", async () => {
    const rows = await prisma.$queryRaw<
      Array<{ tablename: string; indexname: string; indexdef: string }>
    >`
      SELECT
        tablename::text AS tablename,
        indexname::text AS indexname,
        indexdef::text AS indexdef
      FROM pg_indexes
      WHERE schemaname = 'public'
    `;

    const byName = new Map(rows.map((row) => [row.indexname, row]));
    const expected = [
      // 认证/会话
      "User_email_key",
      "User_email_lower_key",
      "Session_token_key",
      "Session_userId_idx",
      "Account_userId_idx",
      "Verification_identifier_idx",
      // 商品（详情按 slug 唯一查询；列表筛选按 isActive+属性索引）
      "Product_slug_key",
      "Product_isActive_roast_idx",
      "Product_isActive_origin_idx",
      "Product_isActive_priceCents_idx",
      // 购物车（用户+商品唯一约束保证合并；按 userId 读取/计数）
      "CartItem_userId_productId_key",
      "CartItem_userId_idx",
      // 订单（订单号/幂等键唯一；我的订单按 userId+createdAt 倒序）
      "Order_orderNo_key",
      "Order_idempotencyKey_key",
      "Order_userId_createdAt_idx",
      "Order_status_createdAt_idx",
      "OrderItem_orderId_idx",
      "OrderItem_productId_idx",
    ];

    for (const indexName of expected) {
      expect(byName.has(indexName), `缺少索引 ${indexName}`).toBe(true);
    }

    const emailLower = byName.get("User_email_lower_key")?.indexdef ?? "";
    expect(emailLower.toLowerCase()).toContain("lower");
  });
});
