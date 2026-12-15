/**
 * 金额以整数“分”存储，展示时格式化为人民币元并保留两位小数。
 */
export function formatPriceCents(cents: number): string {
  if (!Number.isSafeInteger(cents) || cents < 0) {
    throw new RangeError("金额必须是非负的安全整数（单位：分）");
  }

  const yuan = Math.floor(cents / 100);
  const fen = String(cents % 100).padStart(2, "0");
  return `¥${yuan}.${fen}`;
}
