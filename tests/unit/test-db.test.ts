import {
  chmodSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import {
  assertPrivateEnvFile,
  assertSafeTestDatabase,
  UnsafeTestDatabaseError,
  type TestDbGuardInput,
} from "@/tests/support/test-db";

const TEST_URL =
  "postgresql://test:secret@ep-test-branch-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require";
const TEST_UNPOOLED_URL =
  "postgresql://test:secret@ep-test-branch.us-east-2.aws.neon.tech/neondb?sslmode=require";
const DEV_URL =
  "postgresql://dev:secret@ep-dev-branch-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require";
const DEV_UNPOOLED_URL =
  "postgresql://dev:secret@ep-dev-branch.us-east-2.aws.neon.tech/neondb?sslmode=require";
const TEST_BRANCH_ID = "br-test-branch-0123456789";

const validInput: TestDbGuardInput = {
  testDatabaseUrl: TEST_URL,
  testDatabaseUrlUnpooled: TEST_UNPOOLED_URL,
  testDatabaseBranchId: TEST_BRANCH_ID,
  devDatabaseUrls: [DEV_URL, DEV_UNPOOLED_URL],
  nodeEnv: "test",
  confirmation: "test",
};

const tempDir = mkdtempSync(join(tmpdir(), "mini-mall-test-db-"));

afterAll(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

describe("assertSafeTestDatabase：正向确认", () => {
  it("确认、分支 ID 与同一数据库都满足时通过", () => {
    expect(assertSafeTestDatabase(validInput)).toEqual({
      pooledUrl: TEST_URL,
      unpooledUrl: TEST_UNPOOLED_URL,
      databaseName: "neondb",
      branchId: TEST_BRANCH_ID,
      normalizedHost: "ep-test-branch.us-east-2.aws.neon.tech",
    });
  });

  it("缺少或错误的 TEST_DATABASE_CONFIRM 时拒绝", () => {
    expect(() =>
      assertSafeTestDatabase({ ...validInput, confirmation: undefined }),
    ).toThrow(/TEST_DATABASE_CONFIRM/);
    expect(() =>
      assertSafeTestDatabase({ ...validInput, confirmation: "yes" }),
    ).toThrow(/TEST_DATABASE_CONFIRM/);
  });

  it("缺少 pooled 或 unpooled 连接串时拒绝", () => {
    expect(() =>
      assertSafeTestDatabase({ ...validInput, testDatabaseUrl: undefined }),
    ).toThrow(/必须同时配置/);
    expect(() =>
      assertSafeTestDatabase({
        ...validInput,
        testDatabaseUrlUnpooled: undefined,
      }),
    ).toThrow(/必须同时配置/);
  });

  it("生产环境直接拒绝", () => {
    expect(() =>
      assertSafeTestDatabase({ ...validInput, nodeEnv: "production" }),
    ).toThrow(/生产环境/);
  });

  it("拒绝非 PostgreSQL 与非法 URL", () => {
    expect(() =>
      assertSafeTestDatabase({
        ...validInput,
        testDatabaseUrl: "https://example.com/db",
      }),
    ).toThrow(/PostgreSQL/);

    expect(() =>
      assertSafeTestDatabase({ ...validInput, testDatabaseUrl: "not-a-url" }),
    ).toThrow(/合法/);
  });

  it("拒绝示例占位符", () => {
    expect(() =>
      assertSafeTestDatabase({
        ...validInput,
        testDatabaseUrl:
          "postgresql://USER:PASSWORD@HOST-pooler.REGION.aws.neon.tech/DB_test",
      }),
    ).toThrow(/占位符/);
  });

  it("缺少或错误的 TEST_DATABASE_BRANCH_ID 时拒绝", () => {
    expect(() =>
      assertSafeTestDatabase({
        ...validInput,
        testDatabaseBranchId: undefined,
      }),
    ).toThrow(/TEST_DATABASE_BRANCH_ID/);
    expect(() =>
      assertSafeTestDatabase({
        ...validInput,
        testDatabaseBranchId: "not-a-branch",
      }),
    ).toThrow(/TEST_DATABASE_BRANCH_ID/);
  });

  it("pooled/unpooled 数据库名不一致时拒绝", () => {
    expect(() =>
      assertSafeTestDatabase({
        ...validInput,
        testDatabaseUrlUnpooled: TEST_UNPOOLED_URL.replace(
          "/neondb",
          "/other_db",
        ),
      }),
    ).toThrow(/同一个数据库/);
  });

  it("pooled/unpooled 指向不同 Neon 分支时拒绝", () => {
    expect(() =>
      assertSafeTestDatabase({
        ...validInput,
        testDatabaseUrlUnpooled: TEST_UNPOOLED_URL.replace(
          "ep-test-branch",
          "ep-other-branch",
        ),
      }),
    ).toThrow(/同一个 Neon 分支/);
  });

  it("与开发库同主机时拒绝（含 -pooler 归一化）", () => {
    expect(() =>
      assertSafeTestDatabase({
        ...validInput,
        devDatabaseUrls: [
          "postgresql://dev:secret@ep-test-branch.us-east-2.aws.neon.tech/neondb",
        ],
      }),
    ).toThrow(/同一 Neon 主机/);
  });

  it("没有开发库连接串时仍要求正向确认", () => {
    expect(() =>
      assertSafeTestDatabase({ ...validInput, devDatabaseUrls: [] }),
    ).not.toThrow();
    expect(() =>
      assertSafeTestDatabase({
        ...validInput,
        devDatabaseUrls: [],
        confirmation: undefined,
      }),
    ).toThrow(UnsafeTestDatabaseError);
  });
});

describe("assertPrivateEnvFile", () => {
  it.skipIf(process.platform === "win32")(
    "拒绝 group/world 可读的配置文件",
    () => {
      const filePath = join(tempDir, ".env.test.local");

      writeFileSync(filePath, "TEST_DATABASE_URL=placeholder\n");
      chmodSync(filePath, 0o644);
      expect(() => assertPrivateEnvFile(filePath)).toThrow(/600/);

      chmodSync(filePath, 0o600);
      expect(() => assertPrivateEnvFile(filePath)).not.toThrow();
    },
  );
});
