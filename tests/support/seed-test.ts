import path from "node:path";
import { readEnvFile } from "./env";
import {
  assertPrivateEnvFile,
  assertSafeTestDatabase,
  verifyTestDatabaseConnection,
} from "./test-db";

/**
 * 在独立 test 分支上运行管理员种子。
 * 种子本身仍是默认拒绝；这里负责正向确认测试库并在写入前复核实际库名。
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

  if (!testEnv.SEED_ADMIN_EMAIL || !testEnv.SEED_ADMIN_PASSWORD) {
    throw new Error(
      "缺少 SEED_ADMIN_EMAIL 或 SEED_ADMIN_PASSWORD，请在 .env.test.local 中配置。",
    );
  }

  process.env.DATABASE_URL = safeDatabase.pooledUrl;
  process.env.DATABASE_URL_UNPOOLED = safeDatabase.unpooledUrl;
  process.env.SEED_ADMIN_EMAIL = testEnv.SEED_ADMIN_EMAIL;
  process.env.SEED_ADMIN_PASSWORD = testEnv.SEED_ADMIN_PASSWORD;

  await verifyTestDatabaseConnection(
    safeDatabase.databaseName,
    safeDatabase.branchId,
  );

  const { runSeed } = await import("../../prisma/seed");
  await runSeed();
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
