import type { Metadata } from "next";
import Link from "next/link";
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
  ADMIN_USER_KEYWORD_MAX_LENGTH,
  buildAdminUsersHref,
  hasActiveAdminUserFilters,
  parseAdminUserFilters,
} from "@/lib/admin-users";
import { requireAdmin } from "@/lib/auth-guards";
import { formatPriceCents } from "@/lib/money";
import { formatOrderDateTime } from "@/lib/orders";
import { getAdminUsersPage } from "@/lib/user-queries";

export const metadata: Metadata = {
  title: "用户列表",
};

export default async function AdminUsersPage({
  searchParams,
}: PageProps<"/admin/users">) {
  await requireAdmin();

  const rawSearchParams = await searchParams;
  const filters = parseAdminUserFilters(rawSearchParams);
  const { users, pagination } = await getAdminUsersPage(filters);
  const hasFilters = hasActiveAdminUserFilters(filters);

  return (
    <section
      aria-labelledby="admin-users-heading"
      className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8"
    >
      <div>
        <p className="text-xs tracking-[0.2em] text-muted-foreground">USERS</p>
        <h1
          id="admin-users-heading"
          className="mt-2 text-2xl text-primary sm:text-3xl"
        >
          用户列表
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
          只读查看用户概况：订单数为全部订单数量，累计消费不含已取消订单。不提供编辑、禁用、角色调整、删除或密码重置入口。
        </p>
      </div>

      <form
        key={filters.q}
        method="get"
        action="/admin/users"
        aria-label="用户搜索"
        className="mt-6 flex flex-col gap-3 rounded-xl border border-border/70 bg-card/60 p-4 sm:flex-row sm:items-end"
      >
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <label htmlFor="admin-user-q" className="text-sm font-medium">
            搜索昵称或邮箱
          </label>
          <Input
            id="admin-user-q"
            type="search"
            name="q"
            defaultValue={filters.q}
            maxLength={ADMIN_USER_KEYWORD_MAX_LENGTH}
            placeholder="例如：咖啡爱好者 / user@example.com"
            className="bg-background"
          />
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
              <Link href="/admin/users">重置</Link>
            </Button>
          ) : null}
        </div>
      </form>

      {users.length === 0 ? (
        <Card className="mt-5 gap-0 py-0">
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <p className="font-heading text-xl text-primary">
              {hasFilters ? "没有找到符合条件的用户" : "暂无用户"}
            </p>
            <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
              {hasFilters
                ? "试试更换昵称或邮箱关键词。"
                : "顾客注册后，用户会显示在这里。"}
            </p>
            {hasFilters ? (
              <Button asChild variant="outline" className="mt-5">
                <Link href="/admin/users">重置搜索</Link>
              </Button>
            ) : null}
          </div>
        </Card>
      ) : (
        <>
          <div className="mt-5 rounded-xl border border-border/70 bg-background">
            <Table aria-label="用户列表">
              <TableHeader>
                <TableRow>
                  <TableHead>昵称</TableHead>
                  <TableHead>邮箱</TableHead>
                  <TableHead>注册时间</TableHead>
                  <TableHead>订单数</TableHead>
                  <TableHead>累计消费</TableHead>
                  <TableHead>操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell className="min-w-28 font-medium whitespace-normal">
                      {user.name}
                    </TableCell>
                    <TableCell className="min-w-48 whitespace-normal break-all">
                      {user.email}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground tabular-nums">
                      {formatOrderDateTime(user.createdAt)}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {user.orderCount}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {formatPriceCents(user.totalSpentCents)}
                    </TableCell>
                    <TableCell>
                      <Button asChild variant="outline" size="sm">
                        <Link
                          href={`/admin/orders?q=${encodeURIComponent(user.email)}`}
                          aria-label={`查看订单：${user.name}`}
                        >
                          查看订单
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
            <p>{`共 ${pagination.total} 位用户，当前显示第 ${pagination.from}-${pagination.to} 位`}</p>
            {pagination.totalPages > 1 ? (
              <nav aria-label="分页" className="flex items-center gap-2">
                {pagination.page > 1 ? (
                  <Button asChild variant="outline" size="sm">
                    <Link
                      href={buildAdminUsersHref(filters, pagination.page - 1)}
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
                      href={buildAdminUsersHref(filters, pagination.page + 1)}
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
