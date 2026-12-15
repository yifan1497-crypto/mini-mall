"use client";

import Link from "next/link";

export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <html lang="zh-CN">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#f7f3ec",
          color: "#2b211b",
          fontFamily:
            'ui-sans-serif, system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif',
          padding: "24px",
          textAlign: "center",
        }}
      >
        <main>
          <p style={{ fontSize: "12px", letterSpacing: "0.2em", color: "#6d5f53" }}>
            SOMETHING WENT WRONG
          </p>
          <h1 style={{ margin: "8px 0 0", fontSize: "28px", color: "#3d2b21" }}>
            页面出了点问题
          </h1>
          <p
            style={{
              margin: "16px auto 0",
              maxWidth: "28rem",
              lineHeight: 1.8,
              color: "#6d5f53",
            }}
          >
            应用加载时发生了错误。请重试，或返回首页重新开始。
            {error.digest ? (
              <span style={{ display: "block", marginTop: "8px", fontSize: "12px" }}>
                错误编号：{error.digest}
              </span>
            ) : null}
          </p>
          <div
            style={{
              marginTop: "24px",
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "center",
              gap: "12px",
            }}
          >
            <button
              type="button"
              onClick={() => retry()}
              style={{
                border: "1px solid #3d2b21",
                borderRadius: "999px",
                background: "#3d2b21",
                color: "#fbf7f0",
                padding: "10px 20px",
                fontSize: "14px",
                cursor: "pointer",
              }}
            >
              重试
            </button>
            <Link
              href="/"
              style={{
                border: "1px solid #3d2b21",
                borderRadius: "999px",
                color: "#3d2b21",
                padding: "10px 20px",
                fontSize: "14px",
                textDecoration: "none",
              }}
            >
              返回首页
            </Link>
            <Link
              href="/products"
              style={{
                border: "1px solid #3d2b21",
                borderRadius: "999px",
                color: "#3d2b21",
                padding: "10px 20px",
                fontSize: "14px",
                textDecoration: "none",
              }}
            >
              浏览咖啡豆
            </Link>
          </div>
        </main>
      </body>
    </html>
  );
}
