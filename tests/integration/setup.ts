import path from "node:path";
import { beforeAll } from "vitest";
import {
  assertPrivateEnvFile,
  assertSafeTestDatabase,
  verifyTestDatabaseConnection,
} from "../support/test-db";
import { readEnvFile } from "../support/env";

/**
 * 集成测试环境初始化：
 * 1. 读取 .env.local（仅用于对比）与 .env.test.local（测试分支）；
 * 2. 正向确认测试库：TEST_DATABASE_CONFIRM=test、TEST_DATABASE_BRANCH_ID、
 *    pooled/unpooled 指向同一库和分支，且主机不同于开发库；
 * 3. 显式覆盖 DATABASE_URL，保证 lib/db 只连接测试分支；
 * 4. 执行前用 current_database() 复核实际库名。
 */
const root = process.cwd();
const testEnvPath = path.join(root, ".env.test.local");

assertPrivateEnvFile(testEnvPath);

const devEnv = readEnvFile(path.join(root, ".env.local"));
const testEnv = readEnvFile(testEnvPath);

const safeDatabase = assertSafeTestDatabase({
  testDatabaseUrl: testEnv.TEST_DATABASE_URL ?? process.env.TEST_DATABASE_URL,
  testDatabaseUrlUnpooled:
    testEnv.TEST_DATABASE_URL_UNPOOLED ??
    process.env.TEST_DATABASE_URL_UNPOOLED,
  testDatabaseBranchId:
    testEnv.TEST_DATABASE_BRANCH_ID ?? process.env.TEST_DATABASE_BRANCH_ID,
  devDatabaseUrls: [devEnv.DATABASE_URL, devEnv.DATABASE_URL_UNPOOLED],
  nodeEnv: process.env.NODE_ENV,
  confirmation:
    testEnv.TEST_DATABASE_CONFIRM ?? process.env.TEST_DATABASE_CONFIRM,
});

process.env.DATABASE_URL = safeDatabase.pooledUrl;
process.env.DATABASE_URL_UNPOOLED = safeDatabase.unpooledUrl;
process.env.BETTER_AUTH_SECRET =
  testEnv.BETTER_AUTH_SECRET ??
  "integration-test-only-secret-0123456789abcdef";
process.env.BETTER_AUTH_URL =
  testEnv.BETTER_AUTH_URL ?? "http://localhost:3000";
process.env.SEED_ADMIN_EMAIL =
  testEnv.SEED_ADMIN_EMAIL ?? "seed-admin@test.invalid";
process.env.SEED_ADMIN_PASSWORD =
  testEnv.SEED_ADMIN_PASSWORD ?? "integration-test-password-123";

beforeAll(async () => {
  await verifyTestDatabaseConnection(
    safeDatabase.databaseName,
    safeDatabase.branchId,
  );
});
