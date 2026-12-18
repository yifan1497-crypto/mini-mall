/**
 * 认证相关的纯校验规则。
 * 不依赖 Next.js 或数据库，方便 Vitest 直接覆盖；
 * `lib/auth.ts` 只负责把结果转换成 Better Auth 的 APIError。
 */

export const EXAMPLE_AUTH_SECRET = "replace-with-a-random-32-byte-secret";

/** 校验并返回 BETTER_AUTH_SECRET；占位符或过短时拒绝启动。 */
export function resolveAuthSecret(raw: string | undefined): string {
  const secret = (raw ?? "").trim();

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

  return secret;
}

/**
 * MVP 认证端点白名单：只开放注册、登录、登出与读取会话。
 * 其他默认端点（资料编辑、改密码/邮箱、删除账号、找回/重置密码、会话管理等）
 * 在服务端统一拒绝，避免仅靠 UI 隐藏。
 */
export const ALLOWED_AUTH_PATHS = new Set([
  "/sign-up/email",
  "/sign-in/email",
  "/sign-out",
  "/get-session",
]);

export function isForbiddenAuthPath(path: string): boolean {
  const normalized = path.split("?")[0];
  return !ALLOWED_AUTH_PATHS.has(normalized);
}

export type SignUpPayloadResult =
  | { status: "skip" }
  | { status: "ok"; body: Record<string, unknown> }
  | { status: "error"; message: string };

export type AuthRequestDecision =
  | { action: "forbidden"; message: string }
  | { action: "reject"; message: string }
  | { action: "replace-body"; body: Record<string, unknown> }
  | { action: "pass" };

/** 认证 before-hook 的决策逻辑：可单元测试，auth.ts 只负责抛出 APIError。 */
export function decideAuthRequest(
  path: string,
  body: unknown,
): AuthRequestDecision {
  if (isForbiddenAuthPath(path)) {
    return { action: "forbidden", message: "MVP 不开放该账号功能。" };
  }

  if (path !== "/sign-up/email" || !body) {
    return { action: "pass" };
  }

  const result = validateSignUpPayload(body);

  if (result.status === "error") {
    return { action: "reject", message: result.message };
  }

  if (result.status === "ok") {
    return { action: "replace-body", body: result.body };
  }

  // 类型异常交给 Better Auth 的 Zod 校验返回标准错误。
  return { action: "pass" };
}

/**
 * 校验注册请求的昵称与邮箱。
 * - 非字符串交给 Better Auth 的 Zod 校验处理（skip）。
 * - 昵称 2~20 字符；邮箱 ≤254 字符；两者 trim，邮箱转小写。
 * - PRD §6.4。
 */
export function validateSignUpPayload(body: unknown): SignUpPayloadResult {
  if (!body || typeof body !== "object") {
    return { status: "skip" };
  }

  const { name, email } = body as { name?: unknown; email?: unknown };

  if (typeof name !== "string" || typeof email !== "string") {
    return { status: "skip" };
  }

  const normalizedName = name.trim();
  const normalizedEmail = email.trim().toLowerCase();

  if (normalizedName.length < 2 || normalizedName.length > 20) {
    return { status: "error", message: "昵称需为 2~20 个字符。" };
  }

  if (normalizedEmail.length > 254) {
    return { status: "error", message: "邮箱最长 254 个字符。" };
  }

  return {
    status: "ok",
    body: {
      ...(body as Record<string, unknown>),
      name: normalizedName,
      email: normalizedEmail,
    },
  };
}

// ---------------------------------------------------------------------------
// M2-01：注册 / 登录表单校验（纯函数，Server Action 与单元测试共用）
// ---------------------------------------------------------------------------

export const NAME_MIN_LENGTH = 2;
export const NAME_MAX_LENGTH = 20;
export const EMAIL_MAX_LENGTH = 254;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 64;

export const LOGIN_ERROR_MESSAGE = "邮箱或密码错误";
export const DUPLICATE_EMAIL_MESSAGE = "该邮箱已注册，请直接登录。";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return email.length <= EMAIL_MAX_LENGTH && EMAIL_PATTERN.test(email);
}

export type RegisterField =
  | "name"
  | "email"
  | "password"
  | "confirmPassword";

export type LoginField = "email" | "password";

export type AuthFieldErrors = Partial<
  Record<RegisterField | LoginField, string>
>;

export type AuthFormState =
  | { status: "idle" }
  | {
      status: "error";
      formError?: string;
      fieldErrors?: AuthFieldErrors;
      values?: { name?: string; email?: string };
    };

export type RegisterValidationResult =
  | {
      ok: true;
      values: { name: string; email: string; password: string };
    }
  | {
      ok: false;
      fieldErrors: AuthFieldErrors;
      values: { name: string; email: string };
    };

export type LoginValidationResult =
  | { ok: true; values: { email: string; password: string } }
  | { ok: false };

/**
 * 校验注册表单（PRD §6.4）：
 * - 昵称 2~20 字符，trim 后判断；
 * - 邮箱格式合法、最长 254，trim + lowercase；
 * - 密码 8~64 字符，需与确认密码一致。
 */
export function validateRegisterInput(input: {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
}): RegisterValidationResult {
  const name = input.name.trim();
  const email = normalizeEmail(input.email);
  const fieldErrors: AuthFieldErrors = {};

  if (name.length < NAME_MIN_LENGTH || name.length > NAME_MAX_LENGTH) {
    fieldErrors.name = `昵称需为 ${NAME_MIN_LENGTH}~${NAME_MAX_LENGTH} 个字符。`;
  }

  if (!email) {
    fieldErrors.email = "请输入邮箱。";
  } else if (email.length > EMAIL_MAX_LENGTH) {
    fieldErrors.email = `邮箱最长 ${EMAIL_MAX_LENGTH} 个字符。`;
  } else if (!EMAIL_PATTERN.test(email)) {
    fieldErrors.email = "请输入有效的邮箱地址。";
  }

  if (
    input.password.length < PASSWORD_MIN_LENGTH ||
    input.password.length > PASSWORD_MAX_LENGTH
  ) {
    fieldErrors.password = `密码需为 ${PASSWORD_MIN_LENGTH}~${PASSWORD_MAX_LENGTH} 个字符。`;
  }

  if (input.confirmPassword !== input.password) {
    fieldErrors.confirmPassword = "两次输入的密码不一致。";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, fieldErrors, values: { name, email } };
  }

  return { ok: true, values: { name, email, password: input.password } };
}

/**
 * 登录只做最小校验并规范化邮箱。
 * 任何不合法输入都按统一失败处理，避免区分邮箱是否存在或格式细节。
 */
export function validateLoginInput(input: {
  email: string;
  password: string;
}): LoginValidationResult {
  const email = normalizeEmail(input.email);

  if (
    !isValidEmail(email) ||
    input.password.length < PASSWORD_MIN_LENGTH ||
    input.password.length > PASSWORD_MAX_LENGTH
  ) {
    return { ok: false };
  }

  return { ok: true, values: { email, password: input.password } };
}
