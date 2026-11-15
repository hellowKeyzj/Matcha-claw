import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join } from "node:path";
import { resolveStateDir } from "openclaw/plugin-sdk/state-paths";
import { fileURLToPath } from "node:url";
import type { MemoryPluginApi } from "./plugin-api.js";

export function resolveOpenClawStateDir(api?: Pick<MemoryPluginApi, "runtime">): string {
  return api?.runtime?.state?.resolveStateDir?.() ?? resolveStateDir();
}

export function getManagedMemoryOauthPath(): string | undefined {
  const path = process.env.MATCHA_MEMORY_OAUTH_PATH;
  if (path !== undefined && (!isAbsolute(path) || path.includes("\0"))) {
    throw new Error("MATCHA_MEMORY_OAUTH_PATH must be an absolute file path");
  }
  return path;
}

export function getPluginPackageRoot(metaUrl: string): string {
  const moduleDir = dirname(fileURLToPath(metaUrl));
  if (existsSync(join(moduleDir, "package.json"))) {
    return moduleDir;
  }

  if (basename(moduleDir) === "dist") {
    return dirname(moduleDir);
  }

  const parentDir = dirname(moduleDir);
  if (basename(parentDir) === "dist") {
    return dirname(parentDir);
  }

  return parentDir;
}

export function readPluginPackageVersion(metaUrl: string): string {
  try {
    const packageJsonPath = join(getPluginPackageRoot(metaUrl), "package.json");
    const pkg = JSON.parse(readFileSync(packageJsonPath, "utf8")) as { version?: string };
    return pkg.version || "unknown";
  } catch {
    return "unknown";
  }
}
