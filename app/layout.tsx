import type { Metadata } from "next";
import { Noto_Sans_SC, Noto_Serif_SC } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const bodyFont = Noto_Sans_SC({
  variable: "--font-body",
  weight: ["400", "500", "700"],
  display: "swap",
  preload: false,
});

const displayFont = Noto_Serif_SC({
  variable: "--font-display",
  weight: ["400", "600", "700"],
  display: "swap",
  preload: false,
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
    <html
      lang="zh-CN"
      className={`${bodyFont.variable} ${displayFont.variable}`}
    >
      <body className="flex min-h-dvh flex-col bg-background text-foreground antialiased">
        {children}
        <Toaster position="top-center" />
      </body>
    </html>
  );
}
