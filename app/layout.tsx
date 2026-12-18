import type { Metadata } from "next";
import { Noto_Serif } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

// 中文 Web 字体（Noto Sans/Serif SC）会被拆成上百个 unicode-range 切片，
// 实际页面一次加载 30+ 个字体文件（>2MB），严重拖慢 LCP。
// 性能优化后：中文正文/标题使用系统 CJK 字体栈（见 globals.css），
// next/font 仅加载轻量的 Latin 衬线字体用于品牌与数字的衬线气质。
const displayFont = Noto_Serif({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
  preload: true,
});

export const metadata: Metadata = {
  title: {
    default: "Mini Mall Coffee | 小份精选咖啡",
    template: "%s | Mini Mall Coffee",
  },
  description: "少量、精选、有产地故事的精品咖啡豆小店。",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-CN" className={displayFont.variable}>
      <body className="flex min-h-dvh flex-col bg-background text-foreground antialiased">
        {children}
        <Toaster position="top-center" />
      </body>
    </html>
  );
}
