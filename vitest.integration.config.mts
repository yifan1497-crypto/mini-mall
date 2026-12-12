import path from "node:path";
import { defineConfig } from "vitest/config";

/**
 * 集成测试只允许连接独立的 Neon test 分支。
 * setup 文件会读取 .env.test.local 并执行测试库守卫；
 * 没有配置时直接失败，绝不会回退到开发库。
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(process.cwd()),
    },
  },
  test: {
    environment: "node",
    include: ["tests/integration/**/*.test.ts"],
    setupFiles: ["./tests/integration/setup.ts"],
    // 集成测试共享同一个测试分支，串行执行避免互相干扰。
    fileParallelism: false,
    clearMocks: true,
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
