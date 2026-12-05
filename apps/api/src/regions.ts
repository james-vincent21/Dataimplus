// Live proxy pool size per region, from the DataImpulse User API (pool_stats_with_parameters).
// Uses Basic auth with a proxy plan's login/password (POOL_STATS_LOGIN / POOL_STATS_PASSWORD).
import { config } from "./config.js";

export type RegionLevel = "country" | "state" | "city";
export type RegionItem = { key: string; label: string; value: number };

export class RegionError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export const regionsConfigured = () => Boolean(config.poolStatsLogin && config.poolStatsPassword);

// Counts change all the time, but a minute-old snapshot is fine and keeps us well under any rate limit.
const CACHE_MS = 60_000;
const cache = new Map<string, { at: number; items: RegionItem[] }>();

export async function regionStats(level: RegionLevel, country?: string): Promise<{ items: RegionItem[]; checkedAt: string }> {
  if (!regionsConfigured()) throw new RegionError("Live availability is not set up yet.", 503);
  if (level !== "country" && !country) throw new RegionError("Choose a country first.", 400);

  const cacheKey = `${level}:${country ?? ""}`;
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_MS) return { items: hit.items, checkedAt: new Date(hit.at).toISOString() };

  const url = new URL(config.poolStatsUrl);
  url.searchParams.set("groupby", level);
  url.searchParams.set("limit", "5000");
  if (country) url.searchParams.set("countries", country);

  let res: Response;
  try {
    res = await fetch(url, {
      headers: { Authorization: `Basic ${Buffer.from(`${config.poolStatsLogin}:${config.poolStatsPassword}`).toString("base64")}` },
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new RegionError("Could not reach DataImpulse to check availability. Please try again.", 502);
  }
  if (res.status === 401 || res.status === 403) throw new RegionError("Availability check is misconfigured on the server.", 502);
  const data = (await res.json().catch(() => ({}))) as { status?: string; message?: string | null; items?: Partial<RegionItem>[] };
  if (!res.ok || data.status !== "ok" || !Array.isArray(data.items)) {
    throw new RegionError(`Availability check failed${data.message ? `: ${data.message}` : ""}.`, 502);
  }

  const items = data.items
    .filter((i): i is RegionItem => typeof i.key === "string" && typeof i.value === "number" && i.value > 0)
    .map((i) => ({ key: i.key.toLowerCase(), label: typeof i.label === "string" && i.label ? i.label : i.key, value: i.value }))
    .sort((a, b) => b.value - a.value);
  const at = Date.now();
  cache.set(cacheKey, { at, items });
  return { items, checkedAt: new Date(at).toISOString() };
}
