export const DEFAULT_NEXT_PATH = "/";
export const MAX_NEXT_PATH_LENGTH = 512;

const CONTROL_CHAR_PATTERN = /[\u0000-\u001F\u007F]/;

/**
 * 校验登录后的回跳地址，只允许站内路径。
 * 任何外链、协议相对地址（//evil.com）、反斜杠、控制字符、
 * 超过长度限制或指向登录/注册页的值都回退到首页。
 */
export function getSafeNextPath(
  value: string | string[] | undefined,
): string {
  const raw = Array.isArray(value) ? value[0] ?? "" : value ?? "";
  const trimmed = raw.trim();

  if (!trimmed || trimmed.length > MAX_NEXT_PATH_LENGTH) {
    return DEFAULT_NEXT_PATH;
  }

  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    CONTROL_CHAR_PATTERN.test(trimmed)
  ) {
    return DEFAULT_NEXT_PATH;
  }

  let url: URL;
  try {
    url = new URL(trimmed, "http://localhost");
  } catch {
    return DEFAULT_NEXT_PATH;
  }

  if (url.origin !== "http://localhost" || url.username || url.password) {
    return DEFAULT_NEXT_PATH;
  }

  const path = `${url.pathname}${url.search}`;

  if (!path.startsWith("/") || path.startsWith("//")) {
    return DEFAULT_NEXT_PATH;
  }

  // 防止编码后的斜杠/反斜杠绕过后再次被解释为外部地址。
  let decoded: string;
  try {
    decoded = decodeURIComponent(path);
  } catch {
    return DEFAULT_NEXT_PATH;
  }

  if (
    decoded.startsWith("//") ||
    decoded.includes("\\") ||
    CONTROL_CHAR_PATTERN.test(decoded)
  ) {
    return DEFAULT_NEXT_PATH;
  }

  if (url.pathname === "/login" || url.pathname === "/register") {
    return DEFAULT_NEXT_PATH;
  }

  return path;
}

/** 受保护页面跳转登录时使用的地址；默认回首页的不写 next。 */
export function buildLoginRedirect(nextPath?: string): string {
  if (!nextPath) {
    return "/login";
  }

  const safe = getSafeNextPath(nextPath);

  if (safe === DEFAULT_NEXT_PATH) {
    return "/login";
  }

  return `/login?next=${encodeURIComponent(safe)}`;
}

/** 登录/注册页之间互相跳转时保留安全的 next 参数。 */
export function withNextParam(
  path: "/login" | "/register",
  nextPath: string,
): string {
  const safe = getSafeNextPath(nextPath);

  if (safe === DEFAULT_NEXT_PATH) {
    return path;
  }

  return `${path}?next=${encodeURIComponent(safe)}`;
}
