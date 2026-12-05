// Admin API: orders and payments, products, customers, sales stats, activity log and live events.
import { Router, type RequestHandler } from "express";
import { listActivity, logActivity, subscribe } from "./activity.js";
import { addAdmin, listAdmins, removeAdmin } from "./admins.js";
import { listAccounts, refreshAccounts, type AccountRow } from "./auth.js";
import { invoicePdf } from "./invoice.js";
import { cancelOrder, confirmPayment, fulfillOrder } from "./lifecycle.js";
import { getOrder, listOrders, publicOrder, type Order } from "./orders.js";
import { describeCatalogChanges, getProducts, saveProducts, validateCatalog } from "./products.js";
import { reseller } from "./reseller.js";
import { getReview } from "./reviews.js";

const PAID: Order["status"][] = ["paid", "active", "failed", "expired"];
const isSale = (o: Order) => Boolean(o.paidAt) && PAID.includes(o.status);
const round = (n: number) => Math.round(n * 100) / 100;

// Who an order, review or account belongs to: name, email and profile photo.
type Who = { name: string; email: string; image: string | null; userId: string | null };

function accountIndex() {
  const accounts = listAccounts();
  return { byId: new Map(accounts.map((a) => [a.id, a])), byEmail: new Map(accounts.map((a) => [a.email.toLowerCase(), a])) };
}
type Index = ReturnType<typeof accountIndex>;

function orderWho(o: Order, idx: Index): Who | null {
  const acc: AccountRow | undefined = (o.userId ? idx.byId.get(o.userId) : undefined) ?? (o.customer?.email ? idx.byEmail.get(o.customer.email.toLowerCase()) : undefined);
  if (!o.customer && !acc) return null;
  return { name: o.customer?.name || acc?.name || "", email: o.customer?.email || acc?.email || "", image: acc?.image ?? null, userId: acc?.id ?? o.userId ?? null };
}

function activityWho(ref: string | null, idx: Index): Who | null {
  if (!ref) return null;
  if (ref.startsWith("ord_")) {
    const o = getOrder(ref);
    return o ? orderWho(o, idx) : null;
  }
  if (ref.startsWith("rev_")) {
    const r = getReview(ref);
    if (!r) return null;
    const o = r.orderId ? getOrder(r.orderId) : undefined;
    const fromOrder = o ? orderWho(o, idx) : null;
    const acc = r.userId ? idx.byId.get(r.userId) : undefined;
    return { name: r.name, email: fromOrder?.email ?? acc?.email ?? "", image: fromOrder?.image ?? acc?.image ?? null, userId: acc?.id ?? fromOrder?.userId ?? null };
  }
  const acc = idx.byId.get(ref);
  return acc ? { name: acc.name, email: acc.email, image: acc.image, userId: acc.id } : null;
}

// Search used by the admin filters: order id, invoice, code, customer name, email or account id.
function matches(q: string, ...values: (string | null | undefined)[]) {
  return !q || values.some((v) => v?.toLowerCase().includes(q));
}
function orderMatches(o: Order, who: Who | null, q: string) {
  return matches(q, o.id, o.invoiceNumber, o.paymentCode, o.customer?.name, o.customer?.email, o.userId, who?.name, who?.email, who?.userId);
}

function adminOrder(o: Order, idx: Index = accountIndex()) {
  return { ...publicOrder(o), who: orderWho(o, idx), paymentCode: o.paymentCode ?? null, userId: o.userId ?? null, subuserId: o.subuserId ?? null, error: o.error ?? null, stockHeld: Boolean(o.stockHeld) };
}

// Customers = everyone who ordered (by email) plus everyone with an account.
function customers() {
  type C = { id: string; name: string; email: string; image: string | null; userId: string | null; registered: boolean; signedUpAt: string | null; orders: number; paidOrders: number; spent: number; gb: number; firstOrderAt: string | null; lastOrderAt: string | null };
  const map = new Map<string, C>();
  const get = (email: string, name: string) => {
    const key = email.toLowerCase();
    let c = map.get(key);
    if (!c) map.set(key, (c = { id: key, name, email: key, image: null, userId: null, registered: false, signedUpAt: null, orders: 0, paidOrders: 0, spent: 0, gb: 0, firstOrderAt: null, lastOrderAt: null }));
    if (!c.name && name) c.name = name;
    return c;
  };
  for (const a of listAccounts()) {
    const c = get(a.email, a.name);
    c.registered = true;
    c.signedUpAt = a.createdAt;
    c.image = a.image;
    c.userId = a.id;
    if (a.name) c.name = a.name;
  }
  // Oldest first so first/last order dates come out right.
  for (const o of [...listOrders()].reverse()) {
    if (!o.customer?.email) continue;
    const c = get(o.customer.email, o.customer.name);
    c.orders++;
    c.firstOrderAt ??= o.createdAt;
    c.lastOrderAt = o.createdAt;
    if (isSale(o)) {
      c.paidOrders++;
      c.spent = round(c.spent + o.total);
      c.gb += o.gb + (o.bonusGb ?? 0);
    }
  }
  return [...map.values()].sort((a, b) => (b.lastOrderAt ?? b.signedUpAt ?? "").localeCompare(a.lastOrderAt ?? a.signedUpAt ?? ""));
}

function stats(days: number, q = "") {
  const idx = accountIndex();
  const orders = listOrders().filter((o) => orderMatches(o, orderWho(o, idx), q));
  const sales = orders.filter(isSale);
  const now = new Date();
  const todayKey = now.toISOString().slice(0, 10);
  const monthKey = todayKey.slice(0, 7);
  const weekAgo = now.getTime() - 7 * 86_400_000;
  const sum = (list: Order[]) => round(list.reduce((n, o) => n + o.total, 0));

  const daily: { date: string; revenue: number; orders: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = new Date(now.getTime() - i * 86_400_000).toISOString().slice(0, 10);
    const dayOrders = sales.filter((o) => o.paidAt!.slice(0, 10) === date);
    daily.push({ date, revenue: sum(dayOrders), orders: dayOrders.length });
  }

  const byProduct = new Map<string, { name: string; revenue: number; orders: number; gb: number }>();
  for (const o of sales) {
    const p = byProduct.get(o.productName) ?? { name: o.productName, revenue: 0, orders: 0, gb: 0 };
    p.revenue = round(p.revenue + o.total);
    p.orders++;
    p.gb += o.gb + (o.bonusGb ?? 0);
    byProduct.set(o.productName, p);
  }

  const count = (s: Order["status"]) => orders.filter((o) => o.status === s).length;
  const unpaidCancelled = orders.filter((o) => o.status === "cancelled" && o.cancelReason === "unpaid_timeout").length;
  const buyerEmails = new Set(orders.map((o) => o.customer?.email?.toLowerCase()));
  const all = customers().filter((c) => matches(q, c.name, c.email, c.userId) || (q && buyerEmails.has(c.email)));
  return {
    revenue: { total: sum(sales), today: sum(sales.filter((o) => o.paidAt!.startsWith(todayKey))), week: sum(sales.filter((o) => Date.parse(o.paidAt!) >= weekAgo)), month: sum(sales.filter((o) => o.paidAt!.startsWith(monthKey))) },
    orders: { total: orders.length, sales: sales.length, reserved: count("pending_payment"), paid: count("paid"), active: count("active"), failed: count("failed"), expired: count("expired"), cancelled: count("cancelled"), unpaidCancelled },
    customers: { total: all.length, registered: all.filter((c) => c.registered).length, buyers: all.filter((c) => c.paidOrders > 0).length },
    gbSold: sales.reduce((n, o) => n + o.gb + (o.bonusGb ?? 0), 0),
    averageOrder: sales.length ? round(sum(sales) / sales.length) : 0,
    conversion: sales.length + unpaidCancelled ? Math.round((sales.length / (sales.length + unpaidCancelled)) * 100) : null,
    daily,
    topProducts: [...byProduct.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 6),
    topCustomers: all.filter((c) => c.spent > 0).sort((a, b) => b.spent - a.spent).slice(0, 5),
  };
}

export function adminRouter(requireAdmin: RequestHandler) {
  const r = Router();
  r.use("/api/admin", requireAdmin);
  // Fresh account list (names, photos) for every admin request.
  r.use("/api/admin", async (_req, _res, next) => {
    await refreshAccounts();
    next();
  });

  // ----- Who is signed in, and the admin list -----

  r.get("/api/admin/me", (_req, res) => {
    res.json({ admin: res.locals.admin });
  });

  r.get("/api/admin/admins", (_req, res) => {
    const accounts = new Map(listAccounts().map((a) => [a.email.toLowerCase(), a]));
    res.json({ admins: listAdmins().map((a) => ({ ...a, name: accounts.get(a.email)?.name ?? null, image: accounts.get(a.email)?.image ?? null, joined: accounts.has(a.email) })) });
  });

  // Only super admins add or remove admins.
  const superOnly: RequestHandler = (_req, res, next) => {
    if (res.locals.admin?.role !== "super") return void res.status(403).json({ error: "Only a super admin can manage admins." });
    next();
  };

  r.post("/api/admin/admins", superOnly, (req, res) => {
    const by = res.locals.admin?.email ?? "admin key";
    const result = addAdmin((req.body ?? {}).email, by);
    if (typeof result === "string") return void res.status(400).json({ error: result });
    logActivity("admin.added", `${result.email} was made an admin by ${by}`, null);
    res.status(201).json({ ok: true });
  });

  r.delete("/api/admin/admins/:email", superOnly, (req, res) => {
    const email = String(req.params.email).toLowerCase();
    if (email === res.locals.admin?.email) return void res.status(400).json({ error: "You cannot remove yourself." });
    const err = removeAdmin(email);
    if (err) return void res.status(400).json({ error: err });
    logActivity("admin.removed", `${email} is no longer an admin (removed by ${res.locals.admin?.email ?? "admin key"})`, null);
    res.json({ ok: true });
  });

  // Sends a test notification to every open admin panel (bell, toast and sound).
  r.post("/api/admin/notify-test", (_req, res) => {
    const by = res.locals.admin?.name || res.locals.admin?.email || "Admin";
    logActivity("admin.test", `Test notification from ${by}: notifications and sound are working`, null);
    res.json({ ok: true });
  });

  r.get("/api/admin/balance", async (_req, res) => {
    res.json(await reseller.getBalance());
  });

  r.get("/api/admin/stats", (req, res) => {
    const days = Math.min(90, Math.max(7, Number(req.query.days) || 30));
    res.json(stats(days, String(req.query.q ?? "").trim().toLowerCase()));
  });

  // ----- Orders -----

  r.get("/api/admin/orders", (req, res) => {
    const idx = accountIndex();
    const q = String(req.query.q ?? "").trim().toLowerCase();
    res.json({ orders: listOrders().map((o) => adminOrder(o, idx)).filter((o) => !q || orderMatches(getOrder(o.id)!, o.who, q)) });
  });

  r.post("/api/admin/orders/:id/confirm-payment", async (req, res) => {
    res.json({ order: adminOrder(await confirmPayment(String(req.params.id))) });
  });

  r.post("/api/admin/orders/:id/cancel", (req, res) => {
    res.json({ order: adminOrder(cancelOrder(String(req.params.id))) });
  });

  r.post("/api/admin/orders/:id/fulfill", async (req, res) => {
    res.json({ order: adminOrder(await fulfillOrder(String(req.params.id))) });
  });

  r.get("/api/admin/orders/:id/invoice.pdf", async (req, res) => {
    const order = getOrder(String(req.params.id));
    if (!order) return void res.status(404).json({ error: "Order not found." });
    if (!order.paidAt || !order.invoiceNumber) return void res.status(409).json({ error: "Invoices are issued when the payment is confirmed." });
    const pdf = await invoicePdf(order);
    res.set({ "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${order.invoiceNumber}.pdf"`, "Cache-Control": "private, no-store" });
    res.send(pdf);
  });

  // ----- Products -----

  r.get("/api/admin/products", (_req, res) => {
    res.json({ products: getProducts() });
  });

  // Replaces the whole catalog. Existing orders keep the price they were placed at.
  r.put("/api/admin/products", (req, res) => {
    const result = validateCatalog((req.body ?? {}).products);
    if (typeof result === "string") return void res.status(400).json({ error: result });
    const changes = describeCatalogChanges(getProducts(), result);
    saveProducts(result);
    for (const c of changes) logActivity(c.type, c.message, c.ref);
    res.json({ products: result });
  });

  // ----- Customers, activity, live events -----

  r.get("/api/admin/customers", (_req, res) => {
    res.json({ customers: customers() });
  });

  r.get("/api/admin/activity", (req, res) => {
    const limit = Math.min(2000, Math.max(1, Number(req.query.limit) || 300));
    const q = String(req.query.q ?? "").trim().toLowerCase();
    const idx = accountIndex();
    const list = listActivity(q ? 5000 : limit, req.query.notify === "1")
      .map((a) => ({ ...a, who: activityWho(a.ref, idx) }))
      .filter((a) => matches(q, a.message, a.ref, a.who?.name, a.who?.email, a.who?.userId))
      .slice(0, limit);
    res.json({ activity: list });
  });

  r.get("/api/admin/events", (_req, res) => {
    subscribe(res);
  });

  return r;
}
