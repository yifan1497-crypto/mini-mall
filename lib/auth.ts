import { APIError, createAuthMiddleware } from "better-auth/api";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { prisma } from "@/lib/db";

const EXAMPLE_AUTH_SECRET = "replace-with-a-random-32-byte-secret";
const secret = (process.env.BETTER_AUTH_SECRET ?? "").trim();

if (
  !secret ||
  secret.length < 32 ||
  secret === EXAMPLE_AUTH_SECRET ||
  secret.startsWith("replace-with-")
) {
  throw new Error(
    "BETTER_AUTH_SECRET 未配置、长度不足 32，或仍为示例占位符。请生成随机密钥后写入 .env.local。",
  );
}

const baseURL = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";

export const auth = betterAuth({
  secret,
  baseURL,
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  emailAndPassword: {
    enabled: true,
    // PRD §6.4：密码 8~64 个字符，服务端也强制校验。
    minPasswordLength: 8,
    maxPasswordLength: 64,
  },
  session: {
    // 7 天数据库会话（PRD 7.4 / AC-09）。
    expiresIn: 60 * 60 * 24 * 7,
  },
  user: {
    additionalFields: {
      role: {
        // 不使用 Prisma 枚举，避免 Better Auth 附加字段的类型兼容问题。
        type: "string",
        required: false,
        defaultValue: "USER",
        // 普通注册不能自行设置角色，管理员只能由种子脚本创建。
        input: false,
      },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      // PRD §6.4：MVP 不做资料编辑，直接关闭 update-user 端点。
      if (ctx.path === "/update-user" || ctx.path.startsWith("/update-user/")) {
        throw new APIError("FORBIDDEN", { message: "MVP 不开放资料编辑。" });
      }

      if (ctx.path !== "/sign-up/email" || !ctx.body) {
        return;
      }

      const body = ctx.body as { name?: unknown; email?: unknown };

      // 类型异常交给 Better Auth 的 Zod 校验返回标准错误。
      if (typeof body.name !== "string" || typeof body.email !== "string") {
        return;
      }

      // PRD §6.4：昵称 2~20 字符；邮箱最长 254 字符；两者去除首尾空格。
      const name = body.name.trim();
      const email = body.email.trim().toLowerCase();

      if (name.length < 2 || name.length > 20) {
        throw new APIError("BAD_REQUEST", {
          message: "昵称需为 2~20 个字符。",
        });
      }

      if (email.length > 254) {
        throw new APIError("BAD_REQUEST", {
          message: "邮箱最长 254 个字符。",
        });
      }

      return {
        context: {
          ...ctx,
          body: { ...body, name, email },
        },
      };
    }),
  },
  trustedOrigins: [baseURL],
  // nextCookies() 必须是最后一个插件，让 Server Action 能写入会话 Cookie。
  plugins: [nextCookies()],
});
