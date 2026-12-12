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
