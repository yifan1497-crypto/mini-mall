import { Loader2 } from "lucide-react";

/** 路由切换时的主内容加载占位（保留外层导航与页脚）。 */
export function PageLoading({
  label = "正在加载页面内容…",
}: {
  label?: string;
}) {
  return (
    <section
      role="status"
      aria-live="polite"
      aria-label={label}
      className="mx-auto w-full max-w-6xl px-gutter py-section"
    >
      <div className="flex flex-col items-center gap-3 text-center">
        <Loader2
          className="size-8 animate-spin text-primary motion-reduce:animate-none"
          aria-hidden="true"
        />
        <p className="text-sm text-muted-foreground">{label}</p>
      </div>
      <div aria-hidden="true" className="mt-10 grid gap-4">
        <div className="h-7 w-40 max-w-full rounded-md bg-muted" />
        <div className="h-4 w-72 max-w-full rounded-md bg-muted/80" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((index) => (
            <div
              key={index}
              className="h-44 rounded-xl border border-border/60 bg-muted/50"
            />
          ))}
        </div>
      </div>
    </section>
  );
}
