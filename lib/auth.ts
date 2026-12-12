import { APIError, createAuthMiddleware } from "better-auth/api";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { prisma } from "@/lib/db";
import {
  decideAuthRequest,
  resolveAuthSecret,
} from "@/lib/auth-validation";

const secret = resolveAuthSecret(process.env.BETTER_AUTH_SECRET);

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
      const decision = decideAuthRequest(ctx.path, ctx.body);

      if (decision.action === "forbidden") {
        // PRD §6.4：MVP 不做资料编辑，直接关闭 update-user 端点。
        throw new APIError("FORBIDDEN", { message: decision.message });
      }

      if (decision.action === "reject") {
        throw new APIError("BAD_REQUEST", { message: decision.message });
      }

      if (decision.action === "replace-body") {
        return {
          context: {
            ...ctx,
            body: decision.body,
          },
        };
      }

      // 类型异常交给 Better Auth 的 Zod 校验返回标准错误。
      return;
    }),
  },
  trustedOrigins: [baseURL],
  // nextCookies() 必须是最后一个插件，让 Server Action 能写入会话 Cookie。
  plugins: [nextCookies()],
});
