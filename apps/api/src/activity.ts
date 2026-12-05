// Activity log (data/activity.json): what happened to orders, products, reviews and customers.
// Entries marked `notify` also show as admin notifications. Open admin panels get every entry live (SSE).
import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import type { Response } from "express";
import { config } from "./config.js";
import { mongoStore } from "./db.js";

export type ActivityType =
  | "order.created" | "order.paid" | "order.activated" | "order.failed" | "order.cancelled" | "order.reservation_expired" | "order.expired"
  | "product.added" | "product.removed" | "product.updated" | "package.added" | "package.removed" | "package.updated"
  | "review.created" | "customer.signup" | "admin.added" | "admin.removed" | "admin.signin" | "admin.test";

export type Activity = {
  id: string;
  at: string;
  type: ActivityType;
  message: string;
  ref: string | null; // order / product / review id
  notify: boolean;
};

const MAX_ENTRIES = 5000;
const NOTIFY: ActivityType[] = ["order.created", "order.paid", "order.failed", "order.reservation_expired", "review.created", "customer.signup", "admin.test"];

const file = resolve(config.activityFile);
const store = mongoStore<Activity>("activity", config.activityFile);
let entries: Activity[] = store.enabled ? [] : load();

// Called once at startup, before the server takes requests.
export async function loadActivity() {
  const list = await store.load();
  if (list) entries = list;
}

function load(): Activity[] {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as Activity[];
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") console.error(`Could not read ${file}:`, err);
    return [];
  }
}

function persist() {
  if (store.enabled) return store.save(entries);
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(entries, null, 2));
  renameSync(tmp, file);
}

const listeners = new Set<Response>();

export function logActivity(type: ActivityType, message: string, ref: string | null = null) {
  const entry: Activity = { id: `act_${randomBytes(6).toString("hex")}`, at: new Date().toISOString(), type, message, ref, notify: NOTIFY.includes(type) };
  entries.push(entry);
  if (entries.length > MAX_ENTRIES) entries = entries.slice(-MAX_ENTRIES);
  persist();
  const frame = `event: activity\ndata: ${JSON.stringify(entry)}\n\n`;
  for (const res of listeners) res.write(frame);
  return entry;
}

// Newest first.
export function listActivity(limit = 500, onlyNotify = false) {
  const out: Activity[] = [];
  for (let i = entries.length - 1; i >= 0 && out.length < limit; i--) {
    if (!onlyNotify || entries[i].notify) out.push(entries[i]);
  }
  return out;
}

// Server-Sent Events stream for the admin panel.
export function subscribe(res: Response) {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.write(`event: ready\ndata: {}\n\n`);
  listeners.add(res);
  const ping = setInterval(() => res.write(`: ping\n\n`), 25_000);
  res.on("close", () => {
    clearInterval(ping);
    listeners.delete(res);
  });
}
