import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

/** Standalone scripts run outside Next.js. Preserve values already set by the caller. */
export function loadLocalEnv() {
  const envPath = resolve(process.cwd(), ".env.local");
  if (!existsSync(envPath)) return;

  for (const line of readFileSync(envPath, "utf8").split("\n")) {
    const match = line.match(/^\s*([A-Z_]+)=(.*)$/);
    if (!match) continue;
    const [, key, value] = match;
    if (!process.env[key]) process.env[key] = value.trim().replace(/^["']|["']$/g, "");
  }
}

export function getDatabaseUrl(): string {
  if (!process.env.DATABASE_URL) loadLocalEnv();
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set (expected in .env.local)");
  return url;
}
