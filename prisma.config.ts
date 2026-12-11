import path from "node:path";
import { defineConfig } from "prisma/config";

// Prisma CLI 不会自动读取 .env.local。先加载本地文件，再回退到 .env；
// 已存在的进程环境变量（CI / 部署平台）优先，不会被覆盖。
for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(path.resolve(process.cwd(), file));
  } catch {
    // 文件不存在时继续：CI 或部署平台可能直接注入环境变量。
  }
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // CLI（迁移、Studio）使用 Neon 直连串；运行时使用 lib/db.ts 的连接池串。
    url: process.env.DATABASE_URL_UNPOOLED ?? "",
  },
});
