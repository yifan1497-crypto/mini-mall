"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, LogOut, Shield, UserRound } from "lucide-react";
import { logoutAction } from "@/app/(auth)/actions";

export type HeaderUser = {
  name: string;
  email: string;
  role: string;
};

export function UserMenu({ user }: { user: HeaderUser }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    function handlePointerDown(event: PointerEvent) {
      if (
        containerRef.current &&
        event.target instanceof Node &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label={`用户菜单：${user.name}`}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls="user-menu-panel"
        onClick={() => setOpen((value) => !value)}
        className="flex h-11 cursor-pointer items-center gap-1 rounded-lg border border-border bg-background px-2 text-sm transition-colors outline-none hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 sm:h-7"
      >
        <UserRound className="size-4 shrink-0" aria-hidden="true" />
        <span className="max-w-20 truncate sm:max-w-28">{user.name}</span>
        <ChevronDown
          className={`size-3.5 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div
          id="user-menu-panel"
          className="absolute right-0 z-50 mt-2 w-56 rounded-lg border border-border bg-card p-1.5 text-sm shadow-md"
        >
          <div className="px-2.5 py-2">
            <p className="truncate font-medium text-foreground">{user.name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {user.email}
            </p>
          </div>
          <div className="my-1 border-t border-border/70" />
          <Link
            href="/orders"
            onClick={() => setOpen(false)}
            className="flex min-h-11 items-center gap-2 rounded-md px-2.5 py-2 text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <UserRound className="size-4" aria-hidden="true" />
            我的订单
          </Link>
          {user.role === "ADMIN" ? (
            <Link
              href="/admin"
              onClick={() => setOpen(false)}
              className="flex min-h-11 items-center gap-2 rounded-md px-2.5 py-2 text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Shield className="size-4" aria-hidden="true" />
              后台管理
            </Link>
          ) : null}
          <form action={logoutAction}>
            <button
              type="submit"
              className="flex min-h-11 w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <LogOut className="size-4" aria-hidden="true" />
              退出登录
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
