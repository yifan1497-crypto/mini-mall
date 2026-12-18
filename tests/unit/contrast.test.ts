import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

function parseRootTokens(css: string): Record<string, string> {
  const root = css.match(/:root\s*\{([\s\S]*?)\}/)?.[1] ?? "";
  const tokens: Record<string, string> = {};
  for (const match of root.matchAll(/--([a-z-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    tokens[match[1]] = match[2].toLowerCase();
  }
  return tokens;
}

function relativeLuminance(hex: string): number {
  const value = hex.replace("#", "");
  const channels = [0, 2, 4].map((index) => {
    const channel = Number.parseInt(value.slice(index, index + 2), 16) / 255;
    return channel <= 0.03928
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const [r, g, b] = channels;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(foreground: string, background: string): number {
  const a = relativeLuminance(foreground);
  const b = relativeLuminance(background);
  const [high, low] = a > b ? [a, b] : [b, a];
  return (high + 0.05) / (low + 0.05);
}

describe("设计令牌对比度（M4-03）", () => {
  const tokens = parseRootTokens(
    readFileSync("app/globals.css", "utf8"),
  );

  const textPairs: Array<[string, string, string]> = [
    ["正文", "foreground", "background"],
    ["正文卡片", "card-foreground", "card"],
    ["次级文字/页面底", "muted-foreground", "background"],
    ["次级文字/卡片", "muted-foreground", "card"],
    ["次级文字/柔和背景", "muted-foreground", "muted"],
    ["次级文字/次级背景", "muted-foreground", "secondary"],
    ["主按钮文字", "primary-foreground", "primary"],
    ["次级按钮文字", "secondary-foreground", "secondary"],
    ["强调按钮文字", "accent-foreground", "accent"],
    ["错误文字/页面底", "destructive", "background"],
    ["错误文字/卡片", "destructive", "card"],
  ];

  it("关键文字与背景组合达到 WCAG AA（≥4.5:1）", () => {
    for (const [label, fg, bg] of textPairs) {
      expect(tokens[fg], `缺少 --${fg}`).toBeDefined();
      expect(tokens[bg], `缺少 --${bg}`).toBeDefined();
      const ratio = contrastRatio(tokens[fg], tokens[bg]);
      expect(
        ratio,
        `${label} (${tokens[fg]} on ${tokens[bg]}) = ${ratio.toFixed(2)}`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });
});
