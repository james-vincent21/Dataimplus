import express, { type NextFunction, type Request, type Response } from "express";
import { fromNodeHeaders, toNodeHandler } from "better-auth/node";
import { loadActivity, logActivity } from "./activity.js";
import { adminRouter } from "./admin.js";
import { sessionAdmin, type AdminUser } from "./admin-auth.js";
import { loadAdmins } from "./admins.js";
import { loadWallets, walletBalance } from "./wallet.js";
import { auth, googleConfigured, migrateAuth, refreshAccounts } from "./auth.js";
import { blogRouter, loadBlogs } from "./blogs.js";
import { config } from "./config.js";
import { connectDb } from "./db.js";
import { startExpirySweep } from "./expiry.js";
import { invoicePdf } from "./invoice.js";
import { OrderError, startReservationSweep } from "./lifecycle.js";
import { createOrder, getOrder, listOrders, loadOrders, NARROW_TARGETING_MULTIPLIER, publicOrder, RESERVATION_MINUTES, safeEqual } from "./orders.js";
import { customQuote, findPackage, getProducts, loadProducts, productById, takeStock } from "./products.js";
import { RegionError, regionStats, type RegionLevel } from "./regions.js";
import { parseTrafficGb, reseller, resellerConfigured, ResellerError } from "./reseller.js";
import { loadReviews, reviewsRouter } from "./reviews.js";

const MAX_QUANTITY = 20;

const app = express();
// Better Auth reads the raw request body itself, so it must come before express.json().
app.all("/api/auth/{*any}", toNodeHandler(auth));
app.use(express.json({ limit: "200kb" }));

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", service: "api", resellerConfigured: resellerConfigured() });
});

async function sessionUser(req: Request) {
  try {
    return (await auth.api.getSession({ headers: fromNodeHeaders(req.headers) }))?.user ?? null;
  } catch {
    return null;
  }
}

// ---------- Public ----------

app.get("/api/products", (_req, res) => {
  res.json({ products: getProducts() });
});

// Live IP counts: ?level=country, or ?level=state|city&country=bd
app.get("/api/regions", async (req, res) => {
  const level = String(req.query.level ?? "country") as RegionLevel;
  if (!["country", "state", "city"].includes(level)) return void res.status(400).json({ error: "Unknown level." });
  const country = typeof req.query.country === "string" && /^[a-z]{2}$/i.test(req.query.country) ? req.query.country.toLowerCase() : undefined;
  try {
    res.json({ level, country: country ?? null, ...(await regionStats(level, country)) });
  } catch (err) {
    if (err instanceof RegionError) return void res.status(err.status).json({ error: err.message });
    throw err;
  }
});

// State/city names as DataImpulse uses them in the proxy username: lowercase, no separators that break the login.
function regionName(value: unknown) {
  if (typeof value !== "string" || !value.trim()) return null;
  const v = value.trim().toLowerCase();
  return /^[\p{L}\p{N}][\p{L}\p{N} ._'-]{0,59}$/u.test(v) ? v : undefined;
}

const money = (n: number) => `$${Number(n.toFixed(2))}`;

app.post("/api/orders", async (req, res) => {
  const { packageId, quantity, productId, gb, country, state, city, name, email } = (req.body ?? {}) as Record<string, unknown>;
  const countryCode = typeof country === "string" && /^[a-z]{2}$/i.test(country) ? country.toLowerCase() : null;
  const stateName = regionName(state);
  const cityName = regionName(city);
  if (stateName === undefined || cityName === undefined) return void res.status(400).json({ error: "That state or city name is not valid." });
  if ((stateName || cityName) && !countryCode) return void res.status(400).json({ error: "Choose a country to target a state or city." });
  const multiplier = stateName || cityName ? NARROW_TARGETING_MULTIPLIER : 1;
  const region = { country: countryCode, state: stateName, city: cityName };

  // Browsing and the cart work without an account; placing the order (and paying) needs one.
  const user = await sessionUser(req);
  if (!user) return void res.status(401).json({ error: "Please log in to place your order and pay.", code: "LOGIN_REQUIRED" });
  // Billing details for the invoice default to the account.
  const customerName = (typeof name === "string" ? name.replace(/\s+/g, " ").trim() : "") || user?.name || "";
  const customerEmail = ((typeof email === "string" ? email.trim() : "") || user?.email || "").toLowerCase();
  if (customerName.length < 2 || customerName.length > 80) return void res.status(400).json({ error: "Enter your name (2–80 characters)." });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(customerEmail) || customerEmail.length > 120) return void res.status(400).json({ error: "Enter a valid email address." });
  const who = { customer: { name: customerName, email: customerEmail }, userId: user?.id ?? null };

  let order;
  if (packageId !== undefined) {
    const found = findPackage(packageId);
    if (!found) return void res.status(400).json({ error: "Unknown package." });
    const { product, pkg } = found;
    const qty = quantity === undefined ? 1 : Number(quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QUANTITY) return void res.status(400).json({ error: `Quantity must be 1–${MAX_QUANTITY}.` });
    // Reserve stock now; it comes back if the order is not paid in time.
    if (!takeStock(pkg.id, qty)) {
      const left = pkg.stock ?? 0;
      return void res.status(409).json({ error: left > 0 ? `Only ${left} of this package left.` : "This package is sold out right now." });
    }
    order = createOrder({
      poolType: product.poolType,
      productName: product.name,
      packageId: pkg.id,
      quantity: qty,
      gb: pkg.gb * qty,
      bonusGb: pkg.bonusGb ?? 0, // bonus is given once per order, not per quantity
      validDays: pkg.validDays,
      pricePerGb: pkg.pricePerGb * multiplier,
      total: Math.round(pkg.pricePerGb * multiplier * pkg.gb * qty * 100) / 100,
      stockHeld: pkg.stock !== undefined,
      ...region,
      ...who,
    });
  } else {
    // Custom amount, priced from the package tiers.
    const product = productById(productId);
    if (!product?.customGb) return void res.status(400).json({ error: "Custom amounts are not available for this product." });
    const amount = Number(gb);
    const quote = customQuote(product, amount);
    if (!quote) return void res.status(400).json({ error: `Choose a whole number between ${product.customGb.min} and ${product.customGb.max} GB.` });
    order = createOrder({
      poolType: product.poolType,
      productName: product.name,
      packageId: "custom",
      quantity: 1,
      gb: amount,
      bonusGb: 0,
      validDays: quote.validDays,
      pricePerGb: quote.pricePerGb * multiplier,
      total: Math.round(quote.total * multiplier * 100) / 100,
      stockHeld: false,
      ...region,
      ...who,
    });
  }
  const where = cityName || stateName ? `${cityName ?? stateName}, ${countryCode}` : countryCode ?? "any country";
  logActivity("order.created", `New order ${order.id}: ${order.productName} ${order.gb} GB (${where}) · ${money(order.total)} · ${customerName}. Reserved ${RESERVATION_MINUTES} min.`, order.id);
  // The access token is shown once; the browser keeps it to view the order later.
  res.status(201).json({ order: publicOrder(order), accessToken: order.accessToken });
});

function orderFromToken(req: Request) {
  const order = getOrder(String(req.params.id));
  const token = req.get("x-order-token") ?? "";
  return order && safeEqual(token, order.accessToken) ? order : undefined;
}

app.get("/api/orders/:id", async (req, res) => {
  const order = orderFromToken(req);
  if (!order) return void res.status(404).json({ error: "Order not found." });

  let traffic: { leftGb: number | null; left: string | null; used: string | null } | null = null;
  if (order.status === "active" && order.subuserId) {
    try {
      const b = await reseller.getSubUserBalance(order.subuserId);
      traffic = { leftGb: parseTrafficGb(b.balance_format), left: b.balance_format ?? null, used: b.balance_used_format ?? null };
    } catch (err) {
      console.error(`Balance lookup failed for ${order.id}:`, err);
    }
  }
  res.json({ order: publicOrder(order), traffic });
});

// Invoice PDF, once the order is paid.
app.get("/api/orders/:id/invoice.pdf", async (req, res) => {
  const order = orderFromToken(req);
  if (!order) return void res.status(404).json({ error: "Order not found." });
  if (!order.paidAt || !order.invoiceNumber) return void res.status(409).json({ error: "The invoice is ready once the payment is confirmed." });
  const pdf = await invoicePdf(order);
  res.set({ "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${order.invoiceNumber}.pdf"`, "Cache-Control": "private, no-store" });
  res.send(pdf);
});

// Orders placed while signed in, with their access tokens, so they show on any device.
// Header info: wallet balance (0 when logged out) and whether to show the Admin link.
app.get("/api/me", async (req, res) => {
  res.set("Cache-Control", "private, no-store");
  const user = await sessionUser(req);
  if (!user) return void res.json({ signedIn: false, isAdmin: false, role: null, wallet: { balance: 0, currency: "USD" } });
  const admin = await sessionAdmin(req);
  res.json({ signedIn: true, isAdmin: Boolean(admin), role: admin?.role ?? null, wallet: { balance: walletBalance(user.id), currency: "USD" } });
});

app.get("/api/me/orders", async (req, res) => {
  const user = await sessionUser(req);
  if (!user) return void res.status(401).json({ error: "Sign in to see your orders." });
  res.json({ orders: listOrders().filter((o) => o.userId === user.id).map((o) => ({ id: o.id, accessToken: o.accessToken })) });
});

// ---------- Admin (header: x-admin-key) ----------

// Admin access: the ADMIN_API_KEY (counts as super admin), or a Google sign-in with an admin email.
const adminSignins = new Set<string>();
async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const key = req.get("x-admin-key") ?? "";
  if (config.adminApiKey && key && safeEqual(key, config.adminApiKey)) {
    res.locals.admin = { email: null, name: "Admin key", image: null, role: "super", via: "key" } satisfies AdminUser;
    return next();
  }
  const admin = await sessionAdmin(req);
  if (!admin) return void res.status(401).json({ error: "Unauthorized." });
  const { userId, sessionId, ...who } = admin;
  res.locals.admin = who satisfies AdminUser;
  if (!adminSignins.has(sessionId)) {
    adminSignins.add(sessionId);
    logActivity("admin.signin", `${who.name || who.email} opened the admin panel (${who.role === "super" ? "super admin" : "admin"})`, userId);
  }
  next();
}

app.use(adminRouter(requireAdmin));
app.use(blogRouter(requireAdmin));
app.use(reviewsRouter(requireAdmin));

// ---------- Errors ----------

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof OrderError) return void res.status(err.status).json({ error: err.message });
  console.error(err);
  if (err instanceof ResellerError) return void res.status(err.status).json({ error: err.message });
  res.status(500).json({ error: "Internal server error." });
});

async function start() {
  await connectDb();
  await Promise.all([migrateAuth(), loadOrders(), loadProducts(), loadReviews(), loadActivity(), loadBlogs(), refreshAccounts(), loadAdmins(), loadWallets()]);
}

start().then(() => app.listen(config.port, () => {
  console.log(`API listening at http://localhost:${config.port}`);
  startExpirySweep();
  startReservationSweep();
  if (!googleConfigured()) console.warn("GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET not set: Google sign-in is disabled.");
  if (!config.authSecret) console.warn("BETTER_AUTH_SECRET not set: using an insecure development secret.");
  if (!resellerConfigured()) console.warn("RESELLER_API_LOGIN / RESELLER_API_PASSWORD not set: fulfilment and balances are disabled.");
}));
