export const ORDER_NO_PREFIX = "MM";
export const ORDER_DATE_TIME_ZONE = "Asia/Shanghai";

const IDEMPOTENCY_KEY_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assertValidDate(date: Date): void {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new RangeError("日期无效");
  }
}

/**
 * 订单号日期部分 YYYYMMDD，默认按 Asia/Shanghai 时区计算，
 * 避免跨日订单号与本地日期不一致。
 */
export function getOrderDateKey(
  date: Date,
  timeZone: string = ORDER_DATE_TIME_ZONE,
): string {
  assertValidDate(date);

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;

  if (!year || !month || !day) {
    throw new RangeError("无法计算订单日期");
  }

  return `${year}${month}${day}`;
}

/**
 * 订单号：MM + YYYYMMDD + 当日序号（至少 4 位，左补 0）。
 * 超过 9999 时保留完整序号（5 位起）以避免重号。
 */
export function formatOrderNo(dateKey: string, sequence: number): string {
  if (!/^\d{8}$/.test(dateKey)) {
    throw new RangeError("订单日期键需为 YYYYMMDD 格式");
  }
  if (!Number.isSafeInteger(sequence) || sequence < 1) {
    throw new RangeError("订单当日序号必须为正整数");
  }

  return `${ORDER_NO_PREFIX}${dateKey}${String(sequence).padStart(4, "0")}`;
}

/** 幂等键必须是服务端生成的 UUID 格式字符串。 */
export function isValidIdempotencyKey(value: unknown): value is string {
  return typeof value === "string" && IDEMPOTENCY_KEY_PATTERN.test(value);
}

const ORDER_STATUS_LABELS: Record<string, string> = {
  PENDING_SHIPMENT: "待发货",
  SHIPPED: "已发货",
  COMPLETED: "已完成",
  CANCELLED: "已取消",
};

export function getOrderStatusLabel(status: string): string {
  return ORDER_STATUS_LABELS[status] ?? status;
}

export function getPaymentMethodLabel(paymentMethod: string): string {
  return paymentMethod === "MOCK" ? "模拟支付" : paymentMethod;
}

/** 订单时间展示：YYYY-MM-DD HH:mm（Asia/Shanghai）。 */
export function formatOrderDateTime(
  date: Date,
  timeZone: string = ORDER_DATE_TIME_ZONE,
): string {
  assertValidDate(date);

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value;

  const year = get("year");
  const month = get("month");
  const day = get("day");
  const hour = get("hour");
  const minute = get("minute");

  if (!year || !month || !day || !hour || !minute) {
    throw new RangeError("无法格式化订单时间");
  }

  return `${year}-${month}-${day} ${hour}:${minute}`;
}
