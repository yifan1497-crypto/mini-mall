export type StockStatus = "IN_STOCK" | "LOW_STOCK" | "SOLD_OUT";

export const MAX_ORDER_QUANTITY = 99;

function assertValidStock(stock: number): void {
  if (!Number.isSafeInteger(stock) || stock < 0) {
    throw new RangeError("库存必须是非负整数");
  }
}

export function getStockStatus(stock: number): StockStatus {
  assertValidStock(stock);

  if (stock === 0) {
    return "SOLD_OUT";
  }
  if (stock <= 5) {
    return "LOW_STOCK";
  }
  return "IN_STOCK";
}

/** 单次可购买数量上限：min(库存, 99)；售罄时为 0。 */
export function getMaxQuantity(stock: number): number {
  assertValidStock(stock);
  return Math.min(stock, MAX_ORDER_QUANTITY);
}

/**
 * 库存文案：>5 有货；1~5 仅剩 N 件；0 售罄。
 */
export function getStockLabel(stock: number): string {
  const status = getStockStatus(stock);

  if (status === "SOLD_OUT") {
    return "售罄";
  }
  if (status === "LOW_STOCK") {
    return `仅剩 ${stock} 件`;
  }
  return "有货";
}
