import { defineConfig, devices } from "@playwright/test";

/**
 * 会临时新增/启用商品的 E2E（M5-03+）。
 * 默认 E2E 中商城页面用例假定只有 12 款种子商品，因此这类用例单独运行，
 * 避免与筛选/列表/首页计数用例并行相互干扰。
 */
export default defineConfig({
  testDir: "./tests/e2e-catalog",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: "http://localhost:3000",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
