"use client";

import Link from "next/link";
import type { ComponentProps } from "react";

type ClearFiltersLinkProps = Omit<ComponentProps<typeof Link>, "href">;

/**
 * 清除筛选链接：先重置所在表单的非受控输入，再回到 /products。
 * 当 URL 本来就没有筛选参数时，表单 key 不会变化，仅靠重新挂载无法清掉
 * 用户尚未提交的勾选与输入，因此需要显式调用 form.reset()。
 */
export function ClearFiltersLink({
  onClick,
  ...props
}: ClearFiltersLinkProps) {
  return (
    <Link
      {...props}
      href="/products"
      onClick={(event) => {
        event.currentTarget.closest("form")?.reset();
        onClick?.(event);
      }}
    />
  );
}
