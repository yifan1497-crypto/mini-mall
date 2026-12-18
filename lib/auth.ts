import { APIError, createAuthMiddleware } from "better-auth/api";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { resolveAuthSecurityConfig } from "@/lib/auth-config";
import { prisma } from "@/lib/db";
import {
  decideAuthRequest,
  resolveAuthSecret,
} from "@/lib/auth-validation";

const secret = resolveAuthSecret(process.env.BETTER_AUTH_SECRET);

const authConfig = resolveAuthSecurityConfig({
  baseURL: process.env.BETTER_AUTH_URL,
  trustedOriginsEnv: process.env.BETTER_AUTH_TRUSTED_ORIGINS,
  nodeEnv: process.env.NODE_ENV,
  isVercel: process.env.VERCEL === "1",
});

if (authConfig.productionHttpsError) {
  throw new Error(authConfig.productionHttpsError);
}

export const auth = betterAuth({
  secret,
  baseURL: authConfig.baseURL,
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
        // M4-04：只允许白名单内的注册/登录/登出/读取会话端点，其余账号管理端点全部拒绝。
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
  trustedOrigins: authConfig.trustedOrigins,
  advanced: {
    // 显式：生产 https 地址启用 Secure + __Secure- 会话 Cookie；本地 http 调试保持可用。
    useSecureCookies: authConfig.useSecureCookies,
  },
  // nextCookies() 必须是最后一个插件，让 Server Action 能写入会话 Cookie。
  plugins: [nextCookies()],
});
