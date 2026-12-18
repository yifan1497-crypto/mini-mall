import { afterAll, describe, expect, it } from "vitest";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

/**
 * 真实数据库上的认证回归测试。
 * 只允许在 .env.test.local 指向的独立 test 分支运行（见 setup.ts）。
 */
const RUN_ID = `s0-test-${Date.now()}`;
const createdEmails: string[] = [];

function testEmail(label: string): string {
  const email = `${RUN_ID}-${label}@example.com`;
  createdEmails.push(email);
  return email;
}

async function captureError(promise: Promise<unknown>) {
  return promise.then(
    () => null,
    (error: unknown) => error as {
      statusCode?: number;
      body?: { code?: string; message?: string };
    },
  );
}

async function signUp(body: Record<string, unknown>) {
  return auth.api.signUpEmail({ body: body as never });
}

afterAll(async () => {
  if (createdEmails.length > 0) {
    const users = await prisma.user.findMany({
      where: { email: { in: createdEmails } },
      select: { id: true },
    });

    if (users.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: users.map((user) => user.id) } },
      });
    }
  }

  await prisma.$disconnect();
});

describe("注册安全规则", () => {
  it("注册成功，伪造 role 被忽略，昵称/邮箱被规范化", async () => {
    const email = testEmail("role");
    const response = await signUp({
      name: "  测试用户  ",
      email: email.toUpperCase(),
      password: "password123",
      role: "ADMIN",
    });

    expect(response.user.name).toBe("测试用户");
    expect(response.user.email).toBe(email);
    expect(response.user.role).toBe("USER");
  });

  it("密码 7 字符被拒绝", async () => {
    const error = await captureError(
      signUp({
        name: "测试用户",
        email: testEmail("short-password"),
        password: "a".repeat(7),
      }),
    );

    expect(error).not.toBeNull();
    expect(error?.statusCode).toBe(400);
  });

  it("密码 65 字符被拒绝", async () => {
    const error = await captureError(
      signUp({
        name: "测试用户",
        email: testEmail("long-password"),
        password: "a".repeat(65),
      }),
    );

    expect(error).not.toBeNull();
    expect(error?.statusCode).toBe(400);
    expect(error?.body?.code).toBe("PASSWORD_TOO_LONG");
  });

  it("昵称 1 字符与 21 字符被拒绝", async () => {
    const shortName = await captureError(
      signUp({
        name: "a",
        email: testEmail("short-name"),
        password: "password123",
      }),
    );
    const longName = await captureError(
      signUp({
        name: "a".repeat(21),
        email: testEmail("long-name"),
        password: "password123",
      }),
    );

    expect(shortName?.statusCode).toBe(400);
    expect(longName?.statusCode).toBe(400);
  });

  it("邮箱超过 254 字符被拒绝", async () => {
    const email = `${"a".repeat(243)}@example.com`; // 255
    const error = await captureError(
      signUp({ name: "测试用户", email, password: "password123" }),
    );

    expect(error).not.toBeNull();
    expect(error?.statusCode).toBe(400);
  });

  it("大小写不同的重复邮箱被拒绝", async () => {
    const email = testEmail("duplicate");

    await signUp({ name: "测试用户", email, password: "password123" });
    const error = await captureError(
      signUp({
        name: "另一个用户",
        email: email.toUpperCase(),
        password: "password123",
      }),
    );

    expect(error).not.toBeNull();
    expect(error?.statusCode).toBe(422);
    expect(error?.body?.code).toBe("USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL");
  });
});

describe("登录会话与过期（M2-02）", () => {
  it("登录会话保持约 7 天；会话过期后 getSession 返回 null", async () => {
    const email = testEmail("session-expiry");
    await signUp({
      name: "会话测试",
      email,
      password: "password123",
    });

    const { headers, response } = await auth.api.signInEmail({
      body: { email, password: "password123" },
      returnHeaders: true,
    });

    expect(response.user.email).toBe(email);
    const setCookie = headers.get("set-cookie");
    expect(setCookie).toBeTruthy();
    const cookie = setCookie!.split(";")[0];

    const session = await auth.api.getSession({
      headers: new Headers({ cookie }),
    });
    expect(session?.user.email).toBe(email);

    const remainingDays =
      (new Date(session!.session.expiresAt).getTime() - Date.now()) /
      (24 * 60 * 60 * 1000);
    expect(remainingDays).toBeGreaterThan(6.9);
    expect(remainingDays).toBeLessThanOrEqual(7.01);

    // 模拟会话超过 7 天过期：把 expiresAt 改到过去。
    await prisma.session.updateMany({
      where: { userId: session!.user.id },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    const expired = await auth.api.getSession({
      headers: new Headers({ cookie }),
    });
    expect(expired).toBeNull();
  });

describe("安全加固（M4-04）", () => {
  it("密码以哈希形式存储，会话响应不暴露密码且 Cookie 带安全属性", async () => {
    const email = testEmail("password-hash");
    const password = "password123";
    const signUpResponse = await signUp({
      name: "密码安全测试",
      email,
      password,
    });

    expect(signUpResponse.user).not.toHaveProperty("password");

    const account = await prisma.account.findFirst({
      where: { userId: signUpResponse.user.id },
      select: { password: true },
    });
    expect(account?.password).toBeTruthy();
    expect(account?.password).not.toBe(password);
    expect(account?.password).not.toContain(password);
    expect(account?.password!.length).toBeGreaterThanOrEqual(64);

    const { headers, response } = await auth.api.signInEmail({
      body: { email, password },
      returnHeaders: true,
    });
    expect(response.user).not.toHaveProperty("password");

    const setCookie = headers.get("set-cookie");
    expect(setCookie).toBeTruthy();
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toMatch(/SameSite=Lax/i);
    // 本地测试使用 http://localhost，显式配置应关闭 Secure，保证本地可登录。
    expect(setCookie).not.toMatch(/;\s*Secure\b/i);

    const session = await auth.api.getSession({
      headers: new Headers({ cookie: setCookie!.split(";")[0] }),
    });
    expect(session?.user).not.toHaveProperty("password");
  });
});
});
