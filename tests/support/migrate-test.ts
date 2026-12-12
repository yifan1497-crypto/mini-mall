import { spawnSync } from "node:child_process";
import path from "node:path";
import { readEnvFile } from "./env";
import {
  assertPrivateEnvFile,
  assertSafeTestDatabase,
  verifyTestDatabaseConnection,
} from "./test-db";

/**
 * 对独立 test 分支执行 `prisma migrate deploy`（只应用迁移，不重置数据）。
 * 先经过正向测试库守卫，并连接复核 current_database()，再启动 Prisma CLI。
 */
async function main() {
  const root = process.cwd();
  const testEnvPath = path.join(root, ".env.test.local");

  assertPrivateEnvFile(testEnvPath);

  const devEnv = readEnvFile(path.join(root, ".env.local"));
  const testEnv = readEnvFile(testEnvPath);

  const safeDatabase = assertSafeTestDatabase({
    testDatabaseUrl: testEnv.TEST_DATABASE_URL,
    testDatabaseUrlUnpooled: testEnv.TEST_DATABASE_URL_UNPOOLED,
    testDatabaseBranchId: testEnv.TEST_DATABASE_BRANCH_ID,
    devDatabaseUrls: [devEnv.DATABASE_URL, devEnv.DATABASE_URL_UNPOOLED],
    nodeEnv: process.env.NODE_ENV,
    confirmation: testEnv.TEST_DATABASE_CONFIRM,
  });

  process.env.DATABASE_URL = safeDatabase.pooledUrl;
  process.env.DATABASE_URL_UNPOOLED = safeDatabase.unpooledUrl;
  // Prisma 测试配置也只读取这两个键。
  process.env.TEST_DATABASE_URL = safeDatabase.pooledUrl;
  process.env.TEST_DATABASE_URL_UNPOOLED = safeDatabase.unpooledUrl;

  await verifyTestDatabaseConnection(
    safeDatabase.databaseName,
    safeDatabase.branchId,
  );

  const { prisma } = await import("@/lib/db");
  await prisma.$disconnect();

  const result = spawnSync(
    process.platform === "win32" ? "npx.cmd" : "npx",
    ["prisma", "migrate", "deploy", "--config", "prisma.config.test.ts"],
    { stdio: "inherit", env: process.env },
  );

  if (result.status !== 0) {
    process.exitCode = result.status ?? 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
