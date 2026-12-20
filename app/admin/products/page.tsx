import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Plus } from "lucide-react";
import { ProductRowActions } from "@/components/admin/product-row-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ADMIN_PRODUCTS_PAGE_SIZE,
  ADMIN_PRODUCT_KEYWORD_MAX_LENGTH,
  ADMIN_PRODUCT_STATUSES,
  ADMIN_PRODUCT_STATUS_LABELS,
  buildAdminProductsHref,
  getAdminPagination,
  hasActiveAdminProductFilters,
  parseAdminProductFilters,
} from "@/lib/admin-products";
import { getProductSavedNotice } from "@/lib/admin-product-form";
import { requireAdmin } from "@/lib/auth-guards";
import {
  ROAST_LABELS,
  ROAST_LEVELS,
  type RoastLevel,
} from "@/lib/constants";
import { prisma } from "@/lib/db";
import { isRemoteImageUrl } from "@/lib/images";
import { formatPriceCents } from "@/lib/money";
import { formatOrderDateTime } from "@/lib/orders";

export const metadata: Metadata = {
  title: "商品管理",
};

const selectClassName =
  "h-11 rounded-lg border border-input bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 sm:h-8 sm:text-sm";

export default async function AdminProductsPage({
  searchParams,
}: PageProps<"/admin/products">) {
  await requireAdmin();

  const rawSearchParams = await searchParams;
  const filters = parseAdminProductFilters(rawSearchParams);
  const savedRaw = rawSearchParams.saved;
  const savedNotice = getProductSavedNotice(
    Array.isArray(savedRaw) ? savedRaw[0] : savedRaw,
  );

  const where = {
    ...(filters.status === "ACTIVE"
      ? { isActive: true }
      : filters.status === "INACTIVE"
        ? { isActive: false }
        : {}),
    ...(filters.roast ? { roast: filters.roast } : {}),
    ...(filters.q
      ? {
          OR: [
            { name: { contains: filters.q, mode: "insensitive" as const } },
            { origin: { contains: filters.q, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const total = await prisma.product.count({ where });
  const pagination = getAdminPagination(total, filters.page);

  const products =
    pagination.total === 0
      ? []
      : await prisma.product.findMany({
          where,
          orderBy: [{ updatedAt: "desc" }, { slug: "asc" }],
          skip: pagination.skip,
          take: ADMIN_PRODUCTS_PAGE_SIZE,
          select: {
            id: true,
            slug: true,
            name: true,
            origin: true,
            roast: true,
            priceCents: true,
            stock: true,
            isActive: true,
            updatedAt: true,
            imageUrl: true,
            _count: { select: { orderItems: true } },
          },
        });

  const hasFilters = hasActiveAdminProductFilters(filters);

  return (
    <section
      aria-labelledby="admin-products-heading"
      className="mx-auto w-full max-w-5xl px-5 py-8 sm:px-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs tracking-[0.2em] text-muted-foreground">
            PRODUCTS
          </p>
          <h1
            id="admin-products-heading"
            className="mt-2 text-2xl text-primary sm:text-3xl"
          >
            商品管理
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            查看全部商品（含已下架），可按名称/产区搜索、按状态与烘焙度筛选。
          </p>
        </div>
        <Button asChild size="lg" className="h-11 sm:h-9">
          <Link href="/admin/products/new">
            <Plus aria-hidden="true" />
            新增商品
          </Link>
        </Button>
      </div>

      {savedNotice ? (
        <p
          role="status"
          className="mt-4 rounded-lg border border-border bg-secondary/60 px-4 py-2.5 text-sm text-secondary-foreground"
        >
          {savedNotice}
        </p>
      ) : null}

      <form
        key={`${filters.q}|${filters.status}|${filters.roast ?? ""}`}
        method="get"
        action="/admin/products"
        aria-label="商品筛选"
        className="mt-6 flex flex-col gap-3 rounded-xl border border-border/70 bg-card/60 p-4 sm:flex-row sm:flex-wrap sm:items-end"
      >
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <label
            htmlFor="admin-product-q"
            className="text-sm font-medium"
          >
            搜索名称或产区
          </label>
          <Input
            id="admin-product-q"
            type="search"
            name="q"
            defaultValue={filters.q}
            maxLength={ADMIN_PRODUCT_KEYWORD_MAX_LENGTH}
            placeholder="例如：耶加雪菲 / 云南"
            className="bg-background"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="admin-product-status"
            className="text-sm font-medium"
          >
            上下架状态
          </label>
          <select
            id="admin-product-status"
            name="status"
            defaultValue={filters.status}
            className={selectClassName}
          >
            {ADMIN_PRODUCT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {ADMIN_PRODUCT_STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="admin-product-roast" className="text-sm font-medium">
            烘焙度
          </label>
          <select
            id="admin-product-roast"
            name="roast"
            defaultValue={filters.roast ?? ""}
            className={selectClassName}
          >
            <option value="">全部烘焙度</option>
            {ROAST_LEVELS.map((roast: RoastLevel) => (
              <option key={roast} value={roast}>
                {ROAST_LABELS[roast]}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="lg" className="h-11 sm:h-8">
            筛选
          </Button>
          {hasFilters ? (
            <Button
              asChild
              variant="outline"
              size="lg"
              className="h-11 sm:h-8"
            >
              <Link href="/admin/products">重置</Link>
            </Button>
          ) : null}
        </div>
      </form>

      {products.length === 0 ? (
        <Card className="mt-5 gap-0 py-0">
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <p className="font-heading text-xl text-primary">
              {hasFilters ? "没有找到符合条件的商品" : "暂无商品"}
            </p>
            <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
              {hasFilters
                ? "试试更换关键词、放宽状态或烘焙度筛选。"
                : "点击右上角“新增商品”创建第一款咖啡豆。"}
            </p>
            {hasFilters ? (
              <Button asChild variant="outline" className="mt-5">
                <Link href="/admin/products">重置筛选</Link>
              </Button>
            ) : null}
          </div>
        </Card>
      ) : (
        <>
          <div className="mt-5 rounded-xl border border-border/70 bg-background">
            <Table aria-label="商品列表">
              <TableHeader>
                <TableRow>
                  <TableHead>图片</TableHead>
                  <TableHead>名称</TableHead>
                  <TableHead>产区</TableHead>
                  <TableHead>烘焙度</TableHead>
                  <TableHead>价格</TableHead>
                  <TableHead>库存</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead>更新时间</TableHead>
                  <TableHead>操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {products.map((product) => (
                  <TableRow key={product.id}>
                    <TableCell>
                      <Image
                        src={product.imageUrl}
                        alt={`${product.name} 咖啡豆主图`}
                        width={48}
                        height={48}
                        sizes="48px"
                        loading="lazy"
                        unoptimized={isRemoteImageUrl(product.imageUrl)}
                        className="size-12 rounded-lg border border-border/60 object-cover"
                      />
                    </TableCell>
                    <TableCell className="min-w-44 font-medium whitespace-normal">
                      {product.name}
                    </TableCell>
                    <TableCell>{product.origin}</TableCell>
                    <TableCell>{ROAST_LABELS[product.roast]}</TableCell>
                    <TableCell className="tabular-nums">
                      {formatPriceCents(product.priceCents)}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {product.stock}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={product.isActive ? "secondary" : "outline"}
                      >
                        {product.isActive ? "已上架" : "已下架"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground tabular-nums">
                      {formatOrderDateTime(product.updatedAt)}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-start gap-2">
                        <Button asChild variant="outline" size="sm">
                          <Link
                            href={`/admin/products/${product.id}/edit`}
                            aria-label={`编辑 ${product.name}`}
                          >
                            编辑
                          </Link>
                        </Button>
                        <ProductRowActions
                          productId={product.id}
                          productName={product.name}
                          isActive={product.isActive}
                          hasOrders={product._count.orderItems > 0}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
            <p>{`共 ${pagination.total} 件商品，当前显示第 ${pagination.from}-${pagination.to} 件`}</p>
            {pagination.totalPages > 1 ? (
              <nav
                aria-label="分页"
                className="flex items-center gap-2"
              >
                {pagination.page > 1 ? (
                  <Button asChild variant="outline" size="sm">
                    <Link
                      href={buildAdminProductsHref(filters, pagination.page - 1)}
                      rel="prev"
                    >
                      上一页
                    </Link>
                  </Button>
                ) : (
                  <Button variant="outline" size="sm" disabled>
                    上一页
                  </Button>
                )}
                <span className="tabular-nums">
                  第 {pagination.page} / {pagination.totalPages} 页
                </span>
                {pagination.page < pagination.totalPages ? (
                  <Button asChild variant="outline" size="sm">
                    <Link
                      href={buildAdminProductsHref(filters, pagination.page + 1)}
                      rel="next"
                    >
                      下一页
                    </Link>
                  </Button>
                ) : (
                  <Button variant="outline" size="sm" disabled>
                    下一页
                  </Button>
                )}
              </nav>
            ) : null}
          </div>
        </>
      )}
    </section>
  );
}
