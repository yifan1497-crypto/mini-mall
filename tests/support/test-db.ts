/**
 * 测试数据库守卫。
 *
 * 安全原则是“正向确认”，而不是“只要不是开发库就放行”：
 * 1. 必须显式设置 TEST_DATABASE_CONFIRM=test；
 * 2. 必须提供 Neon test 分支的 Branch ID（br-...）；
 * 3. pooled / unpooled 两条连接串必须指向同一数据库与同一 Neon 主机；
 * 4. 测试主机不得与 .env.local 的开发库主机相同；
 * 5. 集成测试与迁移/种子脚本在执行前用 current_database() 与
 *    current_setting('neon.branch_id') 复核实际库名和分支 ID。
 */
import { existsSync, statSync } from "node:fs";

export class UnsafeTestDatabaseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsafeTestDatabaseError";
  }
}

export interface TestDbGuardInput {
  testDatabaseUrl?: string;
  testDatabaseUrlUnpooled?: string;
  testDatabaseBranchId?: string;
  devDatabaseUrls?: Array<string | undefined>;
  nodeEnv?: string;
  confirmation?: string;
}

export interface SafeTestDatabase {
  pooledUrl: string;
  unpooledUrl: string;
  databaseName: string;
  branchId: string;
  normalizedHost: string;
}

const REQUIRED_CONFIRMATION = "test";
const NEON_BRANCH_ID_PATTERN = /^br-[a-z0-9-]+$/i;

function parsePostgresUrl(raw: string, label: string): URL {
  let parsed: URL;

  try {
    parsed = new URL(raw);
  } catch {
    throw new UnsafeTestDatabaseError(`${label} 不是合法的连接串 URL。`);
  }

  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    throw new UnsafeTestDatabaseError(`${label} 必须是 PostgreSQL 连接串。`);
  }

  if (!parsed.hostname) {
    throw new UnsafeTestDatabaseError(`${label} 缺少主机名。`);
  }

  if (
    parsed.username === "USER" ||
    parsed.password === "PASSWORD" ||
    parsed.hostname === "host" ||
    parsed.hostname.includes("example")
  ) {
    throw new UnsafeTestDatabaseError(
      `${label} 仍包含示例占位符，请填写真实测试分支。`,
    );
  }

  return parsed;
}

/** Neon 连接池主机带 `-pooler`，比较时去掉，避免池化/直连绕过检查。 */
function normalizeHost(hostname: string): string {
  return hostname.toLowerCase().replace(/-pooler(?=\.)/, "").replace(/\.$/, "");
}

function databaseNameOf(parsed: URL): string {
  try {
    return decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  } catch {
    throw new UnsafeTestDatabaseError("数据库名无法解码。");
  }
}

/**
 * 校验测试库配置并返回规范化结果。
 * 任何一条规则不满足都失败关闭，绝不回退到开发库。
 */
export function assertSafeTestDatabase(
  input: TestDbGuardInput,
): SafeTestDatabase {
  if (input.nodeEnv === "production") {
    throw new UnsafeTestDatabaseError("生产环境禁止运行测试数据库操作。");
  }

  if (input.confirmation?.trim() !== REQUIRED_CONFIRMATION) {
    throw new UnsafeTestDatabaseError(
      "缺少或错误的 TEST_DATABASE_CONFIRM；必须显式设置为 test。",
    );
  }

  const pooledRaw = input.testDatabaseUrl?.trim();
  const unpooledRaw = input.testDatabaseUrlUnpooled?.trim();

  if (!pooledRaw || !unpooledRaw) {
    throw new UnsafeTestDatabaseError(
      "必须同时配置 TEST_DATABASE_URL 与 TEST_DATABASE_URL_UNPOOLED；测试不会回退到开发库。",
    );
  }

  const pooled = parsePostgresUrl(pooledRaw, "TEST_DATABASE_URL");
  const unpooled = parsePostgresUrl(
    unpooledRaw,
    "TEST_DATABASE_URL_UNPOOLED",
  );

  const pooledDatabase = databaseNameOf(pooled);
  const unpooledDatabase = databaseNameOf(unpooled);

  if (
    !pooledDatabase ||
    !unpooledDatabase ||
    pooledDatabase !== unpooledDatabase
  ) {
    throw new UnsafeTestDatabaseError(
      "TEST_DATABASE_URL 与 TEST_DATABASE_URL_UNPOOLED 必须指向同一个数据库。",
    );
  }

  const branchId = input.testDatabaseBranchId?.trim();

  if (!branchId || !NEON_BRANCH_ID_PATTERN.test(branchId)) {
    throw new UnsafeTestDatabaseError(
      "缺少或错误的 TEST_DATABASE_BRANCH_ID；必须填写 Neon test 分支的 Branch ID（br-...）。",
    );
  }

  const pooledHost = normalizeHost(pooled.hostname);
  const unpooledHost = normalizeHost(unpooled.hostname);

  if (pooledHost !== unpooledHost) {
    throw new UnsafeTestDatabaseError(
      "pooled 与 unpooled 连接串必须指向同一个 Neon 分支。",
    );
  }

  for (const devRaw of input.devDatabaseUrls ?? []) {
    if (!devRaw?.trim()) {
      continue;
    }

    const dev = parsePostgresUrl(devRaw.trim(), "开发库连接串");

    if (normalizeHost(dev.hostname) === pooledHost) {
      throw new UnsafeTestDatabaseError(
        "测试连接串与开发库指向同一 Neon 主机；请使用独立的 test 分支。",
      );
    }
  }

  return {
    pooledUrl: pooledRaw,
    unpooledUrl: unpooledRaw,
    databaseName: pooledDatabase,
    branchId,
    normalizedHost: pooledHost,
  };
}

/** Linux/macOS 下拒绝 group/world 可读的测试配置文件。 */
export function assertPrivateEnvFile(filePath: string): void {
  if (process.platform === "win32") {
    return;
  }

  if (!existsSync(filePath)) {
    throw new UnsafeTestDatabaseError(`${filePath} 不存在。`);
  }

  const mode = statSync(filePath).mode & 0o777;

  if ((mode & 0o077) !== 0) {
    throw new UnsafeTestDatabaseError(
      `${filePath} 权限必须为 600（当前为 ${mode.toString(8)}）。`,
    );
  }
}

/**
 * 执行前复核实际连接的数据库与 Neon 分支。
 * 需要先设置 DATABASE_URL，且由调用方负责断开 Prisma 客户端。
 */
export async function verifyTestDatabaseConnection(
  expectedDatabaseName: string,
  expectedBranchId: string,
): Promise<void> {
  const { prisma } = await import("@/lib/db");
  const rows = await prisma.$queryRaw<
    Array<{ db: string; branch_id: string | null }>
  >`SELECT current_database()::text AS db,
      current_setting('neon.branch_id', true)::text AS branch_id`;
  const row = rows[0];
  const actualDatabase = row?.db;
  const actualBranch = row?.branch_id;

  if (!actualDatabase || actualDatabase !== expectedDatabaseName) {
    throw new UnsafeTestDatabaseError(
      `实际连接的数据库与确认的测试库不一致（期望 ${expectedDatabaseName}，实际 ${actualDatabase ?? "未知"}）。`,
    );
  }

  if (!actualBranch || actualBranch !== expectedBranchId) {
    throw new UnsafeTestDatabaseError(
      "实际连接的 Neon 分支与确认的 test 分支 ID 不一致；拒绝执行。",
    );
  }
}
