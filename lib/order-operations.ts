import { calculateCartSummary, calculateLineTotalCents } from "@/lib/cart";
import { shippingSchema } from "@/lib/checkout-validation";
import { prisma } from "@/lib/db";
import { formatOrderNo, getOrderDateKey, isValidIdempotencyKey } from "@/lib/orders";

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
            product: {
              select: {
                name: true,
                weightGrams: true,
                priceCents: true,
                imageUrl: true,
                isActive: true,
                stock: true,
              },
            },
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
            throw new OrderCreationError("ITEM_UNAVAILABLE", {
              productId: item.productId,
              name: item.product.name,
              reason: "INVALID_QUANTITY",
              availableStock: item.product.stock,
            });
          }

          // 条件扣减：只有上架且库存足够时才成功，防止超卖。
          const updated = await tx.product.updateMany({
            where: {
              id: item.productId,
              isActive: true,
              stock: { gte: item.quantity },
            },
            data: { stock: { decrement: item.quantity } },
          });

          if (updated.count !== 1) {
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
              name: current?.name ?? item.product.name,
              reason,
              availableStock: current?.stock ?? 0,
            });
          }

          if (
            !Number.isSafeInteger(item.product.priceCents) ||
            item.product.priceCents <= 0
          ) {
            throw new Error("商品价格异常，无法创建订单。");
          }

          const lineTotalCents = calculateLineTotalCents(
            item.product.priceCents,
            item.quantity,
          );

          snapshots.push({
            productId: item.productId,
            productName: item.product.name,
            productSpec: `${item.product.weightGrams}g`,
            unitPriceCents: item.product.priceCents,
            imageUrl: item.product.imageUrl,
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
