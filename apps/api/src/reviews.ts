// Customer reviews, stored in data/reviews.json. Customers post and like; the admin replies, hides or deletes.
// Posting needs proof of being a customer: a placed order (id + access token) or a signed-in account.
import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { Router, type Request, type RequestHandler } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { logActivity } from "./activity.js";
import { accountImages, auth } from "./auth.js";
import { config } from "./config.js";
import { mongoStore } from "./db.js";
import { getOrder, safeEqual } from "./orders.js";

export type Review = {
  id: string;
  rating: number; // 1–5
  text: string;
  name: string; // shown publicly
  productName: string | null;
  orderId: string | null; // set when posted from a placed order: "Verified purchase"
  userId: string | null; // set when posted while signed in
  likes: string[]; // voter ids (signed-in user id, or a random id the browser keeps)
  reply: { text: string; at: string } | null; // admin reply
  hidden: boolean;
  createdAt: string;
};

const file = resolve(config.reviewsFile);
const store = mongoStore<Review>("reviews", config.reviewsFile);
let reviews: Review[] = store.enabled ? [] : load();

// Called once at startup, before the server takes requests.
export async function loadReviews() {
  const list = await store.load();
  if (list) reviews = list;
}

function load(): Review[] {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as Review[];
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") console.error(`Could not read ${file}:`, err);
    return [];
  }
}

function persist() {
  if (store.enabled) return store.save(reviews);
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(reviews, null, 2));
  renameSync(tmp, file);
}

async function sessionUser(req: Request) {
  try {
    return (await auth.api.getSession({ headers: fromNodeHeaders(req.headers) }))?.user ?? null;
  } catch {
    return null;
  }
}

// Signed-in users like as themselves; everyone else with the random id their browser keeps.
async function voterId(req: Request) {
  const user = await sessionUser(req);
  if (user) return `u:${user.id}`;
  const id = req.get("x-voter-id") ?? "";
  return /^[A-Za-z0-9_-]{16,64}$/.test(id) ? `v:${id}` : null;
}

// The reviewer's profile photo: from their account, or from the account that placed the reviewed order.
function reviewImage(r: Review, images: Map<string, string>) {
  const userId = r.userId ?? (r.orderId ? getOrder(r.orderId)?.userId : null);
  return userId ? images.get(userId) ?? null : null;
}

function publicReview(r: Review, voter: string | null, images: Map<string, string> = new Map()) {
  return {
    id: r.id,
    rating: r.rating,
    text: r.text,
    name: r.name,
    image: reviewImage(r, images),
    productName: r.productName,
    verified: Boolean(r.orderId),
    likes: r.likes.length,
    liked: voter ? r.likes.includes(voter) : false,
    reply: r.reply,
    createdAt: r.createdAt,
  };
}

function adminReview(r: Review) {
  return { ...publicReview(r, null, accountImages()), orderId: r.orderId, userId: r.userId, hidden: r.hidden };
}

function summary(list: Review[]) {
  const breakdown = [5, 4, 3, 2, 1].map((stars) => ({ stars, count: list.filter((r) => r.rating === stars).length }));
  const average = list.length ? Math.round((list.reduce((n, r) => n + r.rating, 0) / list.length) * 10) / 10 : 0;
  return { average, count: list.length, breakdown };
}

const clean = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");

export function getReview(id: string) {
  return reviews.find((r) => r.id === id);
}

export function reviewsRouter(requireAdmin: RequestHandler) {
  const router = Router();

  // ?sort=top|new
  router.get("/api/reviews", async (req, res) => {
    const voter = await voterId(req);
    const visible = reviews.filter((r) => !r.hidden);
    const sorted = [...visible].sort(req.query.sort === "top"
      ? (a, b) => b.likes.length - a.likes.length || b.createdAt.localeCompare(a.createdAt)
      : (a, b) => b.createdAt.localeCompare(a.createdAt));
    const images = accountImages();
    res.json({ reviews: sorted.map((r) => publicReview(r, voter, images)), summary: summary(visible) });
  });

  router.post("/api/reviews", async (req, res) => {
    const b = (req.body ?? {}) as Record<string, unknown>;
    const rating = Number(b.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return void res.status(400).json({ error: "Choose a star rating from 1 to 5." });
    const text = typeof b.text === "string" ? b.text.trim().replace(/\n{3,}/g, "\n\n") : "";
    if (text.length < 10 || text.length > 1000) return void res.status(400).json({ error: "Write at least 10 characters (max 1,000)." });

    // Proof of being a customer.
    const order = typeof b.orderId === "string" ? getOrder(b.orderId) : undefined;
    const orderOk = Boolean(order && typeof b.orderToken === "string" && safeEqual(b.orderToken, order.accessToken));
    const user = orderOk ? null : await sessionUser(req);
    if (!orderOk && !user) return void res.status(403).json({ error: "Sign in or buy a package to leave a review." });
    if (orderOk && reviews.some((r) => r.orderId === order!.id)) return void res.status(409).json({ error: "You already reviewed this order." });
    if (user && reviews.some((r) => r.userId === user.id && !r.orderId)) return void res.status(409).json({ error: "You already left a review." });

    const name = clean(b.name) || clean(user?.name) || "Customer";
    if (name.length > 40) return void res.status(400).json({ error: "Name is too long (max 40 characters)." });

    const review: Review = {
      id: `rev_${randomBytes(6).toString("hex")}`,
      rating,
      text,
      name,
      productName: orderOk ? order!.productName : null,
      orderId: orderOk ? order!.id : null,
      userId: user?.id ?? null,
      likes: [],
      reply: null,
      hidden: false,
      createdAt: new Date().toISOString(),
    };
    reviews.push(review);
    persist();
    logActivity("review.created", `New ${rating}★ review from ${name}${orderOk ? ` (order ${order!.id})` : ""}: "${text.slice(0, 80)}${text.length > 80 ? "…" : ""}"`, review.id);
    res.status(201).json({ review: publicReview(review, null) });
  });

  // Toggles the like of the current visitor.
  router.post("/api/reviews/:id/like", async (req, res) => {
    const review = reviews.find((r) => r.id === req.params.id && !r.hidden);
    if (!review) return void res.status(404).json({ error: "Review not found." });
    const voter = await voterId(req);
    if (!voter) return void res.status(400).json({ error: "Could not record your like. Please refresh and try again." });
    const i = review.likes.indexOf(voter);
    if (i >= 0) review.likes.splice(i, 1);
    else review.likes.push(voter);
    persist();
    res.json({ likes: review.likes.length, liked: i < 0 });
  });

  // ---------- Admin ----------

  router.get("/api/admin/reviews", requireAdmin, (_req, res) => {
    res.json({ reviews: [...reviews].reverse().map(adminReview), summary: summary(reviews.filter((r) => !r.hidden)) });
  });

  // { reply?: string | null, hidden?: boolean }
  router.patch("/api/admin/reviews/:id", requireAdmin, (req, res) => {
    const review = reviews.find((r) => r.id === req.params.id);
    if (!review) return void res.status(404).json({ error: "Review not found." });
    const b = (req.body ?? {}) as Record<string, unknown>;
    if ("reply" in b) {
      const text = typeof b.reply === "string" ? b.reply.trim() : "";
      if (text.length > 1000) return void res.status(400).json({ error: "Reply is too long (max 1,000 characters)." });
      review.reply = text ? { text, at: new Date().toISOString() } : null;
    }
    if (typeof b.hidden === "boolean") review.hidden = b.hidden;
    persist();
    res.json({ review: adminReview(review) });
  });

  router.delete("/api/admin/reviews/:id", requireAdmin, (req, res) => {
    const before = reviews.length;
    reviews = reviews.filter((r) => r.id !== req.params.id);
    if (reviews.length === before) return void res.status(404).json({ error: "Review not found." });
    persist();
    res.json({ ok: true });
  });

  return router;
}
