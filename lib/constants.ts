export const ROAST_LEVELS = ["LIGHT", "MEDIUM", "DARK"] as const;

export type RoastLevel = (typeof ROAST_LEVELS)[number];

export const ROAST_LABELS: Record<RoastLevel, string> = {
  LIGHT: "浅烘",
  MEDIUM: "中烘",
  DARK: "深烘",
};

export const ORIGINS = [
  "埃塞俄比亚",
  "哥伦比亚",
  "危地马拉",
  "云南",
] as const;

export const PROCESS_METHODS = ["WASHED", "NATURAL", "HONEY"] as const;

export type ProcessMethod = (typeof PROCESS_METHODS)[number];

export const PROCESS_LABELS: Record<ProcessMethod, string> = {
  WASHED: "水洗",
  NATURAL: "日晒",
  HONEY: "蜜处理",
};
