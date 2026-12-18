import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers()),
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn((path: string) => {
    throw new Error(`NEXT_REDIRECT:${path}`);
  }),
}));

vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      getSession: vi.fn(),
    },
  },
}));

import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import {
  getSession,
  requireAdmin,
  requireAdminAction,
  requireUser,
} from "@/lib/auth-guards";

const getSessionMock = vi.mocked(auth.api.getSession);
const redirectMock = vi.mocked(redirect);

function sessionWithRole(role: string) {
  return {
    session: {
      id: "session-1",
      token: "token-1",
      userId: "user-1",
      expiresAt: new Date(Date.now() + 60_000),
      createdAt: new Date(),
      updatedAt: new Date(),
      ipAddress: null,
      userAgent: null,
    },
    user: {
      id: "user-1",
      name: "测试用户",
      email: "user@example.com",
      emailVerified: false,
      image: null,
      role,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  };
}

describe("会话守卫", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("getSession 匿名时返回 null", async () => {
    getSessionMock.mockResolvedValue(null as never);

    await expect(getSession()).resolves.toBeNull();
    expect(getSessionMock).toHaveBeenCalledOnce();
  });

  it("requireUser：匿名重定向到 /login", async () => {
    getSessionMock.mockResolvedValue(null as never);

    await expect(requireUser()).rejects.toThrow("NEXT_REDIRECT:/login");
    expect(redirectMock).toHaveBeenCalledWith("/login");
  });

  it("requireUser：传入站内路径时记录 next 返回地址", async () => {
    getSessionMock.mockResolvedValue(null as never);

    await expect(requireUser("/cart")).rejects.toThrow(
      "NEXT_REDIRECT:/login?next=%2Fcart",
    );
    expect(redirectMock).toHaveBeenCalledWith("/login?next=%2Fcart");
  });

  it("requireUser：非法 next 回退到普通登录页", async () => {
    getSessionMock.mockResolvedValue(null as never);

    await expect(requireUser("https://evil.com")).rejects.toThrow(
      "NEXT_REDIRECT:/login",
    );
    expect(redirectMock).toHaveBeenCalledWith("/login");
  });

  it("requireUser：已登录返回会话", async () => {
    const session = sessionWithRole("USER");
    getSessionMock.mockResolvedValue(session as never);

    await expect(requireUser()).resolves.toBe(session);
    expect(redirectMock).not.toHaveBeenCalled();
  });

  it("requireAdmin：匿名先去 /login", async () => {
    getSessionMock.mockResolvedValue(null as never);

    await expect(requireAdmin()).rejects.toThrow("NEXT_REDIRECT:/login");
    expect(redirectMock).toHaveBeenCalledWith("/login");
  });

  it("requireAdmin：匿名时也可记录 next", async () => {
    getSessionMock.mockResolvedValue(null as never);

    await expect(requireAdmin("/admin")).rejects.toThrow(
      "NEXT_REDIRECT:/login?next=%2Fadmin",
    );
    expect(redirectMock).toHaveBeenCalledWith("/login?next=%2Fadmin");
  });

  it("requireAdmin：普通用户回首页", async () => {
    getSessionMock.mockResolvedValue(sessionWithRole("USER") as never);

    await expect(requireAdmin()).rejects.toThrow("NEXT_REDIRECT:/");
    expect(redirectMock).toHaveBeenCalledWith("/");
  });

  it("requireAdmin：管理员放行", async () => {
    const session = sessionWithRole("ADMIN");
    getSessionMock.mockResolvedValue(session as never);

    await expect(requireAdmin()).resolves.toBe(session);
    expect(redirectMock).not.toHaveBeenCalled();
  });

  it("requireAdminAction：匿名返回 UNAUTHENTICATED 且不重定向", async () => {
    getSessionMock.mockResolvedValue(null as never);

    await expect(requireAdminAction()).resolves.toEqual({
      ok: false,
      reason: "UNAUTHENTICATED",
    });
    expect(redirectMock).not.toHaveBeenCalled();
  });

  it("requireAdminAction：普通用户返回 FORBIDDEN 且不重定向", async () => {
    getSessionMock.mockResolvedValue(sessionWithRole("USER") as never);

    await expect(requireAdminAction()).resolves.toEqual({
      ok: false,
      reason: "FORBIDDEN",
    });
    expect(redirectMock).not.toHaveBeenCalled();
  });

  it("requireAdminAction：仅精确匹配 ADMIN 角色才放行", async () => {
    getSessionMock.mockResolvedValue(sessionWithRole("admin") as never);
    await expect(requireAdminAction()).resolves.toEqual({
      ok: false,
      reason: "FORBIDDEN",
    });

    const session = sessionWithRole("ADMIN");
    getSessionMock.mockResolvedValue(session as never);
    await expect(requireAdminAction()).resolves.toEqual({
      ok: true,
      session,
    });
  });
});
