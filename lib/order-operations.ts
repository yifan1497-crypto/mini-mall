import { calculateCartSummary, calculateLineTotalCents } from "@/lib/cart";
import { shippingSchema } from "@/lib/checkout-validation";
import { prisma } from "@/lib/db";
import {
  formatOrderNo,
  getOrderDateKey,
  getOrderStatusLabel,
  isValidIdempotencyKey,
  type AdvanceableOrderStatus,
  type OrderStatus,
} from "@/lib/orders";

export type OrderUnavailableReason =
  | "INACTIVE"
  | "SOLD_OUT"
  | "INSUFFICIENT_STOCK"
  | "INVALID_QUANTITY";

export type UnavailableOrderItem = {
  productId: string;
  name: string;
  reason: OrderUnavailableReason;
  availableStock: number;
};

export type CreatedOrderSummary = {
  id: string;
  orderNo: string;
};

export type CreateOrderResult =
  | { ok: true; order: CreatedOrderSummary; idempotent: boolean }
  | { ok: false; reason: "INVALID_INPUT" | "EMPTY_CART" | "CONFLICT" }
  | { ok: false; reason: "ITEM_UNAVAILABLE"; item: UnavailableOrderItem };

type OrderCreationFailureReason = "EMPTY_CART" | "ITEM_UNAVAILABLE";

class OrderCreationError extends Error {
  readonly reason: OrderCreationFailureReason;
  readonly item?: UnavailableOrderItem;

  constructor(reason: OrderCreationFailureReason, item?: UnavailableOrderItem) {
    super(reason);
    this.name = "OrderCreationError";
    this.reason = reason;
    this.item = item;
    Object.setPrototypeOf(this, OrderCreationError.prototype);
  }
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

async function findExistingOrder(idempotencyKey: string) {
  return prisma.order.findUnique({
    where: { idempotencyKey },
    select: { id: true, orderNo: true, userId: true },
  });
}

async function resolveExistingOrder(
  idempotencyKey: string,
  userId: string,
): Promise<CreateOrderResult | null> {
  const existing = await findExistingOrder(idempotencyKey);
  if (!existing) {
    return null;
  }
  if (existing.userId !== userId) {
    return { ok: false, reason: "CONFLICT" };
  }
  return {
    ok: true,
    order: { id: existing.id, orderNo: existing.orderNo },
    idempotent: true,
  };
}

/**
 * 从当前用户购物车创建订单（M3-03）：
 * - 幂等键先查重，重复提交返回已有订单；
 * - 事务内按 productId 升序条件扣减库存（isActive 且 stock >= quantity）；
 * - 任一商品失败整笔回滚，不产生部分订单；
 * - 原子递增 DailyOrderCounter 生成唯一订单号；
 * - 写入订单与商品快照，删除已下单的购物车项。
 */
export async function createOrderFromCart(input: {
  userId: string;
  recipientName: string;
  recipientPhone: string;
  address: string;
  idempotencyKey: string;
  now?: Date;
}): Promise<CreateOrderResult> {
  if (!isValidIdempotencyKey(input.idempotencyKey)) {
    return { ok: false, reason: "INVALID_INPUT" };
  }

  const parsedShipping = shippingSchema.safeParse({
    name: input.recipientName,
    phone: input.recipientPhone,
    address: input.address,
  });

  if (!parsedShipping.success) {
    return { ok: false, reason: "INVALID_INPUT" };
  }

  const shipping = parsedShipping.data;

  // 顺序重放：同一用户重复提交同一幂等键直接返回已有订单。
  const existingResult = await resolveExistingOrder(
    input.idempotencyKey,
    input.userId,
  );
  if (existingResult) {
    return existingResult;
  }

  try {
    const order = await prisma.$transaction(
      async (tx) => {
        // 串行化同一用户的并发结算：锁定用户行，避免两个不同幂等键的请求
        // 基于同一购物车快照各自扣减库存并生成两笔订单。
        const lockedUser = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM "User" WHERE id = ${input.userId} FOR UPDATE
        `;
        if (lockedUser.length === 0) {
          throw new OrderCreationError("EMPTY_CART");
        }

        const cartItems = await tx.cartItem.findMany({
          where: { userId: input.userId },
          orderBy: { productId: "asc" },
          select: {
            id: true,
            productId: true,
            quantity: true,
          },
        });

        if (cartItems.length === 0) {
          throw new OrderCreationError("EMPTY_CART");
        }

        const snapshots: Array<{
          productId: string;
          productName: string;
          productSpec: string;
          unitPriceCents: number;
          imageUrl: string;
          quantity: number;
          lineTotalCents: number;
        }> = [];

        for (const item of cartItems) {
          if (
            !Number.isSafeInteger(item.quantity) ||
            item.quantity < 1 ||
            item.quantity > 99
          ) {
            const current = await tx.product.findUnique({
              where: { id: item.productId },
              select: { name: true, stock: true },
            });
            throw new OrderCreationError("ITEM_UNAVAILABLE", {
              productId: item.productId,
              name: current?.name ?? "商品",
              reason: "INVALID_QUANTITY",
              availableStock: current?.stock ?? 0,
            });
          }

          // 条件扣减并在同一语句返回权威商品数据：只有上架且库存足够时才成功，
          // 防止超卖；同时避免先读快照再扣减时管理员并发改价导致订单使用旧价格。
          const updatedRows = await tx.$queryRaw<
            Array<{
              name: string;
              weightGrams: number;
              priceCents: number;
              imageUrl: string;
              stock: number;
            }>
          >`
            UPDATE "Product"
            SET stock = stock - ${item.quantity}::int,
                "updatedAt" = NOW()
            WHERE id = ${item.productId}
              AND "isActive" = true
              AND stock >= ${item.quantity}::int
            RETURNING name, "weightGrams", "priceCents", "imageUrl", stock
          `;
          const product = updatedRows[0];

          if (!product) {
            const current = await tx.product.findUnique({
              where: { id: item.productId },
              select: { name: true, isActive: true, stock: true },
            });

            const reason: OrderUnavailableReason =
              !current || !current.isActive
                ? "INACTIVE"
                : current.stock <= 0
                  ? "SOLD_OUT"
                  : "INSUFFICIENT_STOCK";

            throw new OrderCreationError("ITEM_UNAVAILABLE", {
              productId: item.productId,
              name: current?.name ?? "商品",
              reason,
              availableStock: current?.stock ?? 0,
            });
          }

          if (
            !Number.isSafeInteger(product.priceCents) ||
            product.priceCents <= 0
          ) {
            throw new Error("商品价格异常，无法创建订单。");
          }

          const lineTotalCents = calculateLineTotalCents(
            product.priceCents,
            item.quantity,
          );

          snapshots.push({
            productId: item.productId,
            productName: product.name,
            productSpec: `${product.weightGrams}g`,
            unitPriceCents: product.priceCents,
            imageUrl: product.imageUrl,
            quantity: item.quantity,
            lineTotalCents,
          });
        }

        const summary = calculateCartSummary(
          snapshots.map((item) => ({
            priceCents: item.unitPriceCents,
            quantity: item.quantity,
          })),
        );

        const dateKey = getOrderDateKey(input.now ?? new Date());

        // 原子递增当日订单计数器：并发安全地生成唯一序号。
        // 若计数器行缺失或被重置，用当日已有订单的最大序号自愈，避免重号。
        const orderNoPattern = `MM${dateKey}%`;
        const counterRows = await tx.$queryRaw<
          Array<{ lastSequence: number }>
        >`
          WITH seq AS (
            SELECT COALESCE(
              MAX(CAST(SUBSTRING("orderNo", 11) AS INTEGER)),
              0
            ) AS max_seq
            FROM "Order"
            WHERE "orderNo" LIKE ${orderNoPattern}
          )
          INSERT INTO "DailyOrderCounter" (date, "lastSequence", "updatedAt")
          VALUES (${dateKey}, (SELECT max_seq FROM seq) + 1, NOW())
          ON CONFLICT (date) DO UPDATE
          SET "lastSequence" = GREATEST(
                "DailyOrderCounter"."lastSequence",
                (SELECT max_seq FROM seq)
              ) + 1,
              "updatedAt" = NOW()
          RETURNING "lastSequence"
        `;

        const sequence = Number(counterRows[0]?.lastSequence);
        if (!Number.isSafeInteger(sequence) || sequence < 1) {
          throw new Error("订单序号生成失败。");
        }

        const orderNo = formatOrderNo(dateKey, sequence);

        const created = await tx.order.create({
          data: {
            orderNo,
            userId: input.userId,
            status: "PENDING_SHIPMENT",
            recipientName: shipping.name,
            recipientPhone: shipping.phone,
            address: shipping.address,
            subtotalCents: summary.subtotalCents,
            shippingCents: summary.shippingCents,
            taxCents: summary.taxCents,
            totalCents: summary.totalCents,
            paymentMethod: "MOCK",
            idempotencyKey: input.idempotencyKey,
            items: { create: snapshots },
          },
          select: { id: true, orderNo: true },
        });

        await tx.cartItem.deleteMany({
          where: {
            userId: input.userId,
            id: { in: cartItems.map((item) => item.id) },
          },
        });

        return created;
      },
      { maxWait: 10_000, timeout: 20_000 },
    );

    return { ok: true, order, idempotent: false };
  } catch (error) {
    if (error instanceof OrderCreationError) {
      // 并发重复提交时，另一请求可能已提交订单并清空购物车，
      // 或先扣完库存导致本请求看到“库存不足”；均先回查同幂等键订单。
      const racedResult = await resolveExistingOrder(
        input.idempotencyKey,
        input.userId,
      );
      if (racedResult) {
        return racedResult;
      }

      if (error.reason === "EMPTY_CART") {
        return { ok: false, reason: "EMPTY_CART" };
      }

      return {
        ok: false,
        reason: "ITEM_UNAVAILABLE",
        item: error.item as UnavailableOrderItem,
      };
    }

    if (isUniqueConstraintError(error)) {
      // 并发相同幂等键：唯一约束冲突后回查已提交订单。
      const racedResult = await resolveExistingOrder(
        input.idempotencyKey,
        input.userId,
      );
      return racedResult ?? { ok: false, reason: "CONFLICT" };
    }

    throw error;
  }
}

const ADVANCE_REQUIRED_FROM: Record<AdvanceableOrderStatus, OrderStatus> = {
  SHIPPED: "PENDING_SHIPMENT",
  COMPLETED: "SHIPPED",
};

export type AdvanceOrderStatusResult =
  | {
      ok: true;
      order: {
        id: string;
        previousStatus: OrderStatus;
        status: AdvanceableOrderStatus;
      };
    }
  | { ok: false; formError: string };

/**
 * 管理员推进订单状态（M5-06，调用方必须已完成管理员权限校验）。
 * 只允许 待发货 → 已发货 → 已完成 单向前进一步；
 * 使用条件更新（where status = 合法前置状态）防止跳级、回退和并发重复推进。
 * 不修改订单商品快照、金额或收货信息。
 */
export async function advanceOrderStatusFromAdmin(
  orderId: string,
  nextStatus: string,
): Promise<AdvanceOrderStatusResult> {
  const id = orderId.trim();
  if (!id) {
    return { ok: false, formError: "订单不存在。" };
  }

  if (nextStatus !== "SHIPPED" && nextStatus !== "COMPLETED") {
    return { ok: false, formError: "不支持的订单状态操作。" };
  }

  const expectedFrom = ADVANCE_REQUIRED_FROM[nextStatus];

  const updated = await prisma.order.updateMany({
    where: { id, status: expectedFrom },
    data: { status: nextStatus, updatedAt: new Date() },
  });

  if (updated.count === 1) {
    return {
      ok: true,
      order: { id, previousStatus: expectedFrom, status: nextStatus },
    };
  }

  const existing = await prisma.order.findUnique({
    where: { id },
    select: { status: true },
  });

  if (!existing) {
    return { ok: false, formError: "订单不存在。" };
  }

  return {
    ok: false,
    formError: `当前状态为“${getOrderStatusLabel(existing.status)}”，不能变更为“${getOrderStatusLabel(nextStatus)}”。`,
  };
}

export type CancelOrderResult =
  | {
      ok: true;
      order: {
        id: string;
        previousStatus: "PENDING_SHIPMENT";
        status: "CANCELLED";
      };
    }
  | { ok: false; formError: string };

/**
 * 管理员取消待发货订单并回补库存（M5-07，调用方必须已完成管理员权限校验）。
 * 同一事务内：条件更新 PENDING_SHIPMENT → CANCELLED，然后按订单项数量回补商品库存。
 * 只有条件更新命中才回补库存，因此并发/重复取消最多成功一次，库存只回补一次；
 * 任一库存更新失败则整个事务回滚（状态也不会变为已取消）。
 * 不修改订单商品快照、金额或收货信息。
 */
export async function cancelOrderFromAdmin(
  orderId: string,
): Promise<CancelOrderResult> {
  const id = orderId.trim();
  if (!id) {
    return { ok: false, formError: "订单不存在。" };
  }

  return prisma.$transaction(
    async (tx) => {
      const updated = await tx.order.updateMany({
        where: { id, status: "PENDING_SHIPMENT" },
        data: { status: "CANCELLED", updatedAt: new Date() },
      });

      if (updated.count !== 1) {
        const existing = await tx.order.findUnique({
          where: { id },
          select: { status: true },
        });
        if (!existing) {
          return { ok: false, formError: "订单不存在。" };
        }
        return {
          ok: false,
          formError: `当前状态为“${getOrderStatusLabel(existing.status)}”，只有待发货订单可以取消。`,
        };
      }

      const items = await tx.orderItem.findMany({
        where: { orderId: id },
        orderBy: { productId: "asc" },
        select: { productId: true, quantity: true },
      });

      // 按 productId 聚合数量，固定升序更新以降低多订单并发取消时的死锁风险。
      const quantityByProduct = new Map<string, number>();
      for (const item of items) {
        quantityByProduct.set(
          item.productId,
          (quantityByProduct.get(item.productId) ?? 0) + item.quantity,
        );
      }

      for (const [productId, quantity] of Array.from(
        quantityByProduct.entries(),
      ).sort(([a], [b]) => a.localeCompare(b))) {
        if (!Number.isSafeInteger(quantity) || quantity <= 0) {
          throw new Error("订单商品数量异常，无法回补库存。");
        }
        await tx.product.update({
          where: { id: productId },
          data: { stock: { increment: quantity } },
        });
      }

      return {
        ok: true,
        order: {
          id,
          previousStatus: "PENDING_SHIPMENT",
          status: "CANCELLED",
        },
      };
    },
    { maxWait: 10_000, timeout: 20_000 },
  );
}
