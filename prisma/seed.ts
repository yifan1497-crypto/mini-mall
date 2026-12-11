/**
 * 种子入口（S0-03 先建立骨架）。
 * 12 款商品在 M1-01 写入；管理员账号在 S0-04 由 Better Auth 创建。
 * 后续实现必须按 slug / email 幂等 upsert。
 */
async function main() {
  console.log(
    "Seed entry ready. Demo products arrive in M1-01; admin account arrives in S0-04.",
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
