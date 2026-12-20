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

export const ORDER_STATUSES = [
  "PENDING_SHIPMENT",
  "SHIPPED",
  "COMPLETED",
  "CANCELLED",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** 管理员可推进到的目标状态（取消由 M5-07 单独处理）。 */
export type AdvanceableOrderStatus = "SHIPPED" | "COMPLETED";

const ORDER_STATUS_LABELS: Record<string, string> = {
  PENDING_SHIPMENT: "待发货",
  SHIPPED: "已发货",
  COMPLETED: "已完成",
  CANCELLED: "已取消",
};

export function getOrderStatusLabel(status: string): string {
  return ORDER_STATUS_LABELS[status] ?? status;
}

export function isOrderStatus(value: unknown): value is OrderStatus {
  return (
    typeof value === "string" &&
    (ORDER_STATUSES as readonly string[]).includes(value)
  );
}

const NEXT_ORDER_STATUS: Record<OrderStatus, AdvanceableOrderStatus | null> = {
  PENDING_SHIPMENT: "SHIPPED",
  SHIPPED: "COMPLETED",
  COMPLETED: null,
  CANCELLED: null,
};

/** 返回当前状态唯一合法的下一个状态；终态或未知状态返回 null。 */
export function getNextOrderStatus(
  status: string,
): AdvanceableOrderStatus | null {
  if (!isOrderStatus(status)) {
    return null;
  }
  return NEXT_ORDER_STATUS[status];
}

/** 只允许沿 待发货 → 已发货 → 已完成 单向前进一步。 */
export function isAllowedOrderStatusTransition(
  from: string,
  to: string,
): boolean {
  return to !== from && getNextOrderStatus(from) === to;
}

export const ORDER_STATUS_SAVED_NOTICES = {
  shipped: "订单已标记为已发货。",
  completed: "订单已标记为已完成。",
  cancelled: "订单已取消，库存已回补。",
} as const;

export type OrderStatusSavedNoticeKey = keyof typeof ORDER_STATUS_SAVED_NOTICES;

/** 只识别白名单内的状态更新提示键，非法值返回 null。 */
export function getOrderStatusSavedNotice(raw: unknown): string | null {
  if (typeof raw !== "string" || !Object.hasOwn(ORDER_STATUS_SAVED_NOTICES, raw)) {
    return null;
  }
  return ORDER_STATUS_SAVED_NOTICES[raw as OrderStatusSavedNoticeKey];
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
