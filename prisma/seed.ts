/**
 * 种子入口。
 * S0-04：创建管理员账号；12 款商品在 M1-01 写入。
 * 安全原则：默认拒绝。管理员只能由本脚本在账号不存在时创建；
 * 绝不自动提升任何已存在的普通用户，也不自动重置已有管理员的密码。
 */
import path from "node:path";
import { verifyPassword } from "better-auth/crypto";

const EXAMPLE_ADMIN_PASSWORD = "replace-with-a-strong-password";

// Prisma CLI 不会自动读取 .env.local；先加载本地文件，再回退到 .env。
// 已存在的进程环境变量优先（CI / 部署平台注入）。
for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(path.resolve(process.cwd(), file));
  } catch {
    // 文件不存在时继续。
  }
}

async function main() {
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;

  if (!email || !password) {
    throw new Error(
      "缺少 SEED_ADMIN_EMAIL 或 SEED_ADMIN_PASSWORD，请在 .env.local 中配置。",
    );
  }

  if (
    password === EXAMPLE_ADMIN_PASSWORD ||
    password.startsWith("replace-with-")
  ) {
    throw new Error(
      "SEED_ADMIN_PASSWORD 仍为示例占位符，请生成随机密码后写入 .env.local。",
    );
  }

  if (password.length < 8 || password.length > 64) {
    throw new Error("SEED_ADMIN_PASSWORD 必须为 8~64 个字符。");
  }

  // 动态导入：必须在加载环境变量之后执行，lib/db 初始化时读取 DATABASE_URL。
  const { prisma } = await import("@/lib/db");
  const { auth } = await import("@/lib/auth");

  try {
    const existing = await prisma.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" } },
      select: {
        id: true,
        role: true,
        accounts: { select: { providerId: true, password: true } },
      },
    });

    if (existing) {
      // 默认拒绝：已存在的普通账号绝不自动提权。
      if (existing.role !== "ADMIN") {
        throw new Error(
          "种子邮箱已被非管理员账号占用；按默认拒绝原则不会自动提权。请人工处理。",
        );
      }

      const credentials = existing.accounts.filter(
        (account) =>
          account.providerId === "credential" && account.password !== null,
      );
      const passwordHash = credentials[0]?.password;

      if (credentials.length !== 1 || !passwordHash) {
        throw new Error(
          "管理员账号的凭据记录异常（需要唯一的 credential 密码记录）；拒绝自动处理。",
        );
      }

      const matches = await verifyPassword({
        hash: passwordHash,
        password,
      });

      if (!matches) {
        throw new Error(
          "管理员账号已存在，但密码与 SEED_ADMIN_PASSWORD 不匹配；拒绝自动修改。请人工处理。",
        );
      }

      console.log("管理员账号已存在且凭据匹配，无需修改。");
      return;
    }

    // 仅在账号确实不存在时创建，确保密码哈希与验证流程与 Better Auth 一致。
    // 非 Next.js 请求上下文中 nextCookies 会安全跳过写 Cookie。
    const created = await auth.api.signUpEmail({
      body: { name: "Admin", email, password },
    });

    const userId = created?.user?.id;

    if (!userId) {
      throw new Error("管理员账号创建失败。");
    }

    try {
      await prisma.user.update({
        where: { id: userId },
        data: { role: "ADMIN" },
      });
    } catch (error) {
      // 只回滚本次新建的账号，避免留下占用种子邮箱的普通账号。
      await prisma.user.delete({ where: { id: userId } }).catch(() => undefined);
      throw error;
    }

    // signUpEmail 默认 autoSignIn 会创建一个未使用的会话，立即清理。
    await prisma.session.deleteMany({ where: { userId } });

    console.log("管理员账号已创建；已清理种子登录产生的会话。");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
