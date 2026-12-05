// DataImpulse Reseller API client. Server-only: the API login/password must never reach the browser.
import { config } from "./config.js";
import type { PoolType } from "./products.js";

export class ResellerError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

// Tokens live 24h; refresh an hour early.
const TOKEN_TTL_MS = 23 * 60 * 60 * 1000;
let cachedToken: { value: string; expiresAt: number } | null = null;

export function resellerConfigured() {
  return Boolean(config.resellerLogin && config.resellerPassword);
}

async function getToken(): Promise<string> {
  if (cachedToken && Date.now() < cachedToken.expiresAt) return cachedToken.value;
  if (!resellerConfigured()) throw new ResellerError("Reseller API credentials are not set (RESELLER_API_LOGIN / RESELLER_API_PASSWORD).", 503);

  const res = await fetch(`${config.resellerBaseUrl}/user/token/get`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ login: config.resellerLogin, password: config.resellerPassword }),
  });
  const data = (await res.json().catch(() => ({}))) as { token?: string };
  if (!res.ok || !data.token) throw new ResellerError(`Token request failed (HTTP ${res.status}).`, 502);

  cachedToken = { value: data.token, expiresAt: Date.now() + TOKEN_TTL_MS };
  return data.token;
}

type CallOptions = { query?: Record<string, string | number>; body?: unknown };

async function call<T>(method: "GET" | "POST", path: string, opts: CallOptions = {}, retried = false): Promise<T> {
  const token = await getToken();
  const url = new URL(`${config.resellerBaseUrl}${path}`);
  for (const [k, v] of Object.entries(opts.query ?? {})) url.searchParams.set(k, String(v));

  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(opts.body ? { "Content-Type": "application/json" } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });

  // Token revoked or expired early: get a new one once.
  if (res.status === 401 && !retried) {
    cachedToken = null;
    return call<T>(method, path, opts, true);
  }

  const data = (await res.json().catch(() => ({}))) as T & { message?: string; success?: boolean };
  if (!res.ok || data.success === false) {
    throw new ResellerError(`DataImpulse ${path} failed (HTTP ${res.status})${data.message ? `: ${data.message}` : ""}`, 502);
  }
  return data;
}

export type SubUser = { id: number; label?: string; login: string; password: string; balance?: number };
export type SubUserBalance = { balance_format?: string; balance_used_format?: string; [key: string]: unknown };

export const reseller = {
  getBalance: () => call<{ balance: number }>("GET", "/user/balance"),

  createSubUser: (input: { label: string; poolType: PoolType; threads: number; countries?: string[] }) =>
    call<SubUser>("POST", "/sub-user/create", {
      body: {
        label: input.label,
        threads: input.threads,
        pool_type: input.poolType,
        allowed_ips: [],
        ...(input.countries?.length ? { default_pool_parameters: { countries: input.countries } } : {}),
      },
    }),

  // traffic is in GB (per the docs' example); test with a small amount before going live.
  addTraffic: (subuserId: number, gb: number) =>
    call<{ success: boolean; message?: string }>("POST", "/sub-user/balance/add", { body: { subuser_id: subuserId, traffic: gb } }),

  getSubUserBalance: (subuserId: number) => call<SubUserBalance>("GET", "/sub-user/balance/get", { query: { subuser_id: subuserId } }),

  dropBalance: (subuserId: number) =>
    call<{ success: boolean }>("POST", "/sub-user/balance/drop", { body: { subuser_id: subuserId } }),

  setBlocked: (subuserId: number, blocked: boolean) =>
    call<{ success: boolean }>("POST", "/sub-user/set-blocked", { body: { subuser_id: subuserId, blocked } }),
};

// "12.01 GB" / "512 MB" / "1.2 TB" -> GB
export function parseTrafficGb(formatted: unknown): number | null {
  if (typeof formatted !== "string") return null;
  const m = formatted.trim().match(/^([\d.,]+)\s*(B|KB|MB|GB|TB)$/i);
  if (!m) return null;
  const value = Number(m[1].replace(/,/g, ""));
  const scale: Record<string, number> = { B: 1 / 1024 ** 3, KB: 1 / 1024 ** 2, MB: 1 / 1024, GB: 1, TB: 1024 };
  return Number.isFinite(value) ? value * scale[m[2].toUpperCase()] : null;
}
