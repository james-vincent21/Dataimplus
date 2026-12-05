// Orders: MongoDB collection "orders" (or data/orders.json without MONGODB_URI).
//
// Life of an order:
//   pending_payment  placed at checkout; package stock is reserved for RESERVATION_MINUTES
//   cancelled        not paid in time (stock goes back), or cancelled by the admin
//   paid             admin confirmed the payment: invoice number + 12-character code are issued
//   active           proxy created and traffic added (fulfilment)
//   failed           paid, but fulfilment failed; the admin can retry
//   expired          the package's valid days ran out
import { randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { config } from "./config.js";
import { mongoStore } from "./db.js";
import type { PoolType } from "./products.js";

export type OrderStatus = "pending_payment" | "paid" | "active" | "failed" | "expired" | "cancelled";
export const RESERVATION_MINUTES = 20;

export type Customer = { name: string; email: string };

export type Order = {
  id: string;
  accessToken: string;
  poolType: PoolType;
  productName: string;
  packageId: string;
  quantity: number; // how many of the package; gb is already multiplied
  gb: number;
  bonusGb: number;
  validDays: number;
  pricePerGb: number;
  total: number;
  country: string | null;
  state?: string | null; // state/city targeting is billed at 2x (see NARROW_TARGETING_MULTIPLIER)
  city?: string | null;
  customer?: Customer | null;
  userId?: string | null; // signed-in account that placed it
  status: OrderStatus;
  createdAt: string;
  reservedUntil?: string; // unpaid orders are cancelled after this
  stockHeld?: boolean; // true while this order holds package stock
  paidAt?: string;
  invoiceNumber?: string; // INV-2026-00001, issued on payment
  paymentCode?: string; // 12 random A–Z/0–9 characters, issued on payment
  cancelledAt?: string;
  cancelReason?: "unpaid_timeout" | "admin";
  activatedAt?: string;
  expiresAt?: string;
  subuserId?: number;
  proxyLogin?: string;
  proxyPassword?: string;
  trafficAdded?: boolean;
  error?: string;
};

const file = resolve(config.dataFile);
const store = mongoStore<Order>("orders", config.dataFile);
let orders: Order[] = store.enabled ? [] : migrate(load());

// Called once at startup, before the server takes requests.
export async function loadOrders() {
  const list = await store.load();
  if (list) orders = migrate(list);
}

function load(): Order[] {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as Order[];
  } catch {
    return [];
  }
}

// Orders saved before reservations/invoices existed.
function migrate(list: Order[]) {
  let changed = false;
  for (const o of list) {
    if (o.status === "pending_payment" && !o.reservedUntil) {
      o.reservedUntil = new Date(Date.parse(o.createdAt) + RESERVATION_MINUTES * 60_000).toISOString();
      changed = true;
    }
    // Orders activated before payments were tracked were paid when activated.
    if ((o.status === "active" || o.status === "expired") && !o.paidAt) {
      o.paidAt = o.activatedAt ?? o.createdAt;
      changed = true;
    }
  }
  for (const o of list) {
    if (o.paidAt && !o.invoiceNumber) {
      o.invoiceNumber = nextInvoiceNumber(list, o.paidAt);
      o.paymentCode = uniquePaymentCode(list);
      changed = true;
    }
  }
  if (changed) setTimeout(persist, 0);
  return list;
}

function persist() {
  if (store.enabled) return store.save(orders);
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(orders, null, 2));
  renameSync(tmp, file);
}

export function createOrder(input: Omit<Order, "id" | "accessToken" | "status" | "createdAt" | "reservedUntil">): Order {
  const now = Date.now();
  const order: Order = {
    ...input,
    id: `ord_${randomBytes(6).toString("hex")}`,
    accessToken: randomBytes(24).toString("base64url"),
    status: "pending_payment",
    createdAt: new Date(now).toISOString(),
    reservedUntil: new Date(now + RESERVATION_MINUTES * 60_000).toISOString(),
  };
  orders.push(order);
  persist();
  return order;
}

export function getOrder(id: string) {
  return orders.find((o) => o.id === id);
}

// Newest first.
export function listOrders() {
  return [...orders].reverse();
}

export function updateOrder(id: string, patch: Partial<Order>) {
  const order = getOrder(id);
  if (!order) return undefined;
  Object.assign(order, patch);
  persist();
  return order;
}

// ---------- Payment identifiers ----------

const CODE_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

function uniquePaymentCode(list: Order[] = orders) {
  for (;;) {
    let code = "";
    for (let i = 0; i < 12; i++) code += CODE_CHARS[randomInt(CODE_CHARS.length)];
    // Needs at least one letter and one digit, so it reads as a code.
    if (!/[A-Z]/.test(code) || !/\d/.test(code)) continue;
    if (!list.some((o) => o.paymentCode === code)) return code;
  }
}

// INV-<year>-<5-digit sequence>; the sequence restarts each year.
function nextInvoiceNumber(list: Order[] = orders, at = new Date().toISOString()) {
  const year = at.slice(0, 4);
  const prefix = `INV-${year}-`;
  const last = list.reduce((max, o) => (o.invoiceNumber?.startsWith(prefix) ? Math.max(max, Number(o.invoiceNumber.slice(prefix.length)) || 0) : max), 0);
  return `${prefix}${String(last + 1).padStart(5, "0")}`;
}

// Marks an order paid and issues its invoice number and payment code (once).
export function markPaid(id: string) {
  const order = getOrder(id);
  if (!order) return undefined;
  const paidAt = order.paidAt ?? new Date().toISOString();
  return updateOrder(id, {
    status: "paid",
    paidAt,
    invoiceNumber: order.invoiceNumber ?? nextInvoiceNumber(orders, paidAt),
    paymentCode: order.paymentCode ?? uniquePaymentCode(),
    cancelledAt: undefined,
    cancelReason: undefined,
    reservedUntil: undefined,
    error: undefined,
  });
}

export const isPaid = (o: Order) => Boolean(o.paidAt);

export function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

// DataImpulse bills state/city (and ZIP/ASN) targeting at double the standard rate.
export const NARROW_TARGETING_MULTIPLIER = 2;

// Region targeting goes in the proxy username: login__cr.bd;city.dhaka (country is required with state/city).
export function proxyLoginFor(o: Pick<Order, "proxyLogin" | "country" | "state" | "city">) {
  if (!o.proxyLogin) return null;
  const parts = [o.country && `cr.${o.country}`, o.state && `state.${o.state}`, o.city && `city.${o.city}`].filter(Boolean);
  return o.state || o.city ? `${o.proxyLogin}__${parts.join(";")}` : o.proxyLogin;
}

// What the customer may see. Never includes the access token.
export function publicOrder(o: Order) {
  const active = o.status === "active";
  return {
    id: o.id,
    poolType: o.poolType,
    productName: o.productName,
    packageId: o.packageId,
    quantity: o.quantity ?? 1,
    gb: o.gb,
    bonusGb: o.bonusGb ?? 0,
    validDays: o.validDays,
    pricePerGb: o.pricePerGb,
    total: o.total,
    country: o.country,
    state: o.state ?? null,
    city: o.city ?? null,
    customer: o.customer ?? null,
    status: o.status,
    createdAt: o.createdAt,
    reservedUntil: o.status === "pending_payment" ? o.reservedUntil ?? null : null,
    paidAt: o.paidAt ?? null,
    invoiceNumber: o.invoiceNumber ?? null,
    paymentCode: o.paidAt ? o.paymentCode ?? null : null,
    cancelledAt: o.cancelledAt ?? null,
    cancelReason: o.cancelReason ?? null,
    activatedAt: o.activatedAt ?? null,
    expiresAt: o.expiresAt ?? null,
    proxy: active && o.proxyLogin ? { host: config.proxyHost, port: config.proxyPort, login: proxyLoginFor(o)!, password: o.proxyPassword ?? "" } : null,
  };
}
