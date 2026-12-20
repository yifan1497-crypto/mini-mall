/**
 * 种子入口。
 * S0-04：创建管理员账号；M1-01：按 slug 幂等写入 12 款演示商品。
 * 安全原则：默认拒绝。管理员只能由本脚本在账号不存在时创建；
 * 绝不自动提升任何已存在的普通用户，也不自动重置已有管理员的密码。
 */
import path from "node:path";
import { verifyPassword } from "better-auth/crypto";
import {
  decideSeedAction,
  validateSeedCredentials,
} from "../lib/seed-admin";
import {
  buildSeedProductUpsert,
  SEED_PRODUCTS,
} from "../lib/seed-products";

// Prisma CLI 不会自动读取 .env.local；先加载本地文件，再回退到 .env。
// 已存在的进程环境变量优先（CI / 部署平台注入）。
for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(path.resolve(process.cwd(), file));
  } catch {
    // 文件不存在时继续。
  }
}

export async function runSeed() {
  const { email, password } = validateSeedCredentials(
    process.env.SEED_ADMIN_EMAIL,
    process.env.SEED_ADMIN_PASSWORD,
  );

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

    let passwordMatches = false;

    if (existing) {
      const credentials = existing.accounts.filter(
        (account) =>
          account.providerId === "credential" && account.password !== null,
      );
      const passwordHash = credentials[0]?.password;

      if (credentials.length === 1 && passwordHash) {
        passwordMatches = await verifyPassword({
          hash: passwordHash,
          password,
        });
      }
    }

    const decision = decideSeedAction(existing, passwordMatches);

    if (decision.action === "reject") {
      throw new Error(decision.reason);
    }

    if (decision.action === "noop") {
      console.log("管理员账号已存在且凭据匹配，无需修改。");
    } else {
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
        await prisma.user
          .delete({ where: { id: userId } })
          .catch(() => undefined);
        throw error;
      }

      // signUpEmail 默认 autoSignIn 会创建一个未使用的会话，立即清理。
      await prisma.session.deleteMany({ where: { userId } });

      console.log("管理员账号已创建；已清理种子登录产生的会话。");
    }

    // 商品种子：按唯一 slug upsert，可重复执行且不产生重复商品；
    // 只新建缺失商品，不覆盖已有商品的库存、价格、简介与上下架/精选状态。
    for (const product of SEED_PRODUCTS) {
      await prisma.product.upsert(buildSeedProductUpsert(product));
    }

    console.log(`商品种子完成：${SEED_PRODUCTS.length} 款已按 slug 幂等写入。`);
  } finally {
    await prisma.$disconnect();
  }
}

const isDirectRun =
  Boolean(process.argv[1]) && path.basename(process.argv[1]) === "seed.ts";

if (isDirectRun) {
  runSeed().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
