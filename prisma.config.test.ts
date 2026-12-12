import path from "node:path";
import { defineConfig } from "prisma/config";
import { readEnvFile } from "./tests/support/env";
import {
  assertPrivateEnvFile,
  assertSafeTestDatabase,
} from "./tests/support/test-db";

/**
 * 测试分支专用 Prisma 配置。
 * 即使有人直接执行 `prisma ... --config prisma.config.test.ts`，
 * 也会经过与测试脚本相同的正向守卫，不会回退到开发库。
 */
const root = process.cwd();
const testEnvPath = path.resolve(root, ".env.test.local");

assertPrivateEnvFile(testEnvPath);

const testEnv = readEnvFile(testEnvPath);
const devEnv = readEnvFile(path.resolve(root, ".env.local"));

const safeDatabase = assertSafeTestDatabase({
  testDatabaseUrl: testEnv.TEST_DATABASE_URL,
  testDatabaseUrlUnpooled: testEnv.TEST_DATABASE_URL_UNPOOLED,
  testDatabaseBranchId: testEnv.TEST_DATABASE_BRANCH_ID,
  devDatabaseUrls: [devEnv.DATABASE_URL, devEnv.DATABASE_URL_UNPOOLED],
  nodeEnv: process.env.NODE_ENV,
  confirmation: testEnv.TEST_DATABASE_CONFIRM,
});

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    // 测试分支的种子必须经过测试库守卫，绝不复用开发环境的 seed 入口。
    seed: "tsx tests/support/seed-test.ts",
  },
  datasource: {
    url: safeDatabase.unpooledUrl,
  },
});
