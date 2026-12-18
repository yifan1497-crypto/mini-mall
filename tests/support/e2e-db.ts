import { randomUUID } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { readEnvFile } from "./env";

/**
 * E2E 只用于准备边界数据（库存不足/售罄/超 99 件等），
 * 通过 Neon HTTP 执行参数化 SQL，不引入额外依赖。
 */
export function getSql() {
  let connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    const env = readEnvFile(".env.local");
    if (!env.DATABASE_URL) {
      throw new Error("DATABASE_URL 未设置，无法准备 E2E 边界数据。");
    }
    connectionString = env.DATABASE_URL;
  }
  return neon(connectionString);
}

export async function getUserIdByEmail(
  sql: ReturnType<typeof getSql>,
  email: string,
): Promise<string> {
  const rows = (await sql`
    SELECT id FROM "User" WHERE email = ${email} LIMIT 1
  `) as Array<{ id: string }>;
  if (!rows[0]) {
    throw new Error(`未找到测试用户 ${email}`);
  }
  return rows[0].id;
}

export async function getProductBySlug(
  sql: ReturnType<typeof getSql>,
  slug: string,
): Promise<{ id: string; stock: number }> {
  const rows = (await sql`
    SELECT id, stock FROM "Product" WHERE slug = ${slug} LIMIT 1
  `) as Array<{ id: string; stock: number }>;
  if (!rows[0]) {
    throw new Error(`未找到商品 ${slug}`);
  }
  return rows[0];
}

export async function insertCartItem(
  sql: ReturnType<typeof getSql>,
  input: { userId: string; productId: string; quantity: number },
) {
  const now = new Date().toISOString();
  await sql`
    INSERT INTO "CartItem" (id, "userId", "productId", quantity, "createdAt", "updatedAt")
    VALUES (${randomUUID()}, ${input.userId}, ${input.productId}, ${input.quantity}, ${now}, ${now})
  `;
}
