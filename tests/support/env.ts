import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";

/** 只解析键值，不打印任何内容。文件不存在时返回空对象。 */
export function readEnvFile(
  filePath: string,
): Record<string, string | undefined> {
  if (!existsSync(filePath)) {
    return {};
  }

  return parseEnv(readFileSync(filePath, "utf8"));
}
