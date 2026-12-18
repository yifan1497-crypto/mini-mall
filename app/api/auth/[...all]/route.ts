import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";

const handlers = toNextJsHandler(auth);

/**
 * GET /api/auth/get-session 的响应供浏览器同源脚本读取；
 * 为避免 session.token 暴露给 JavaScript（削弱 HttpOnly 的纵深防御），
 * 在 HTTP 层裁剪 token，仅保留用户与会话展示字段。
 * 服务端 auth.api.getSession 仍可正常读取完整会话。
 */
export async function GET(request: Request) {
  const response = await handlers.GET(request);

  if (!response.ok) {
    return response;
  }

  const url = new URL(request.url);
  if (!url.pathname.endsWith("/get-session")) {
    return response;
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    return response;
  }

  const data: unknown = await response.json();
  const headers = new Headers(response.headers);
  headers.delete("content-length");
  headers.delete("content-encoding");

  if (
    data &&
    typeof data === "object" &&
    "session" in data &&
    data.session &&
    typeof data.session === "object"
  ) {
    const safeSession = { ...(data.session as Record<string, unknown>) };
    delete safeSession.token;
    return Response.json(
      { ...(data as Record<string, unknown>), session: safeSession },
      { status: response.status, headers },
    );
  }

  return Response.json(data, { status: response.status, headers });
}

export const POST = handlers.POST;
