// Client for our own Express API (/api is forwarded to it by next.config.ts).

export type PoolType = "residential" | "residential_premium" | "datacenter" | "mobile";

export type Package = {
  id: string;
  gb: number;
  pricePerGb: number;
  originalPricePerGb?: number;
  bonusGb?: number;
  validDays: number;
  ribbon?: { text: string; tag?: string };
  highlight?: boolean;
  featured?: boolean;
  showSave?: boolean;
  savePercent?: number;
  stock?: number; // undefined = unlimited
};

export type Product = {
  id: string;
  poolType: PoolType;
  name: string;
  tagline: string;
  features: string[];
  packages: Package[];
  customGb?: { min: number; max: number };
};

export type Order = {
  id: string;
  poolType: PoolType;
  productName: string;
  packageId: string;
  quantity: number;
  gb: number;
  bonusGb: number;
  validDays: number;
  pricePerGb: number;
  total: number;
  country: string | null;
  state: string | null;
  city: string | null;
  customer: { name: string; email: string } | null;
  status: "pending_payment" | "paid" | "active" | "failed" | "expired" | "cancelled";
  createdAt: string;
  reservedUntil: string | null;
  paidAt: string | null;
  invoiceNumber: string | null;
  paymentCode: string | null;
  cancelledAt: string | null;
  cancelReason: "unpaid_timeout" | "admin" | null;
  activatedAt: string | null;
  expiresAt: string | null;
  proxy: { host: string; port: number; login: string; password: string } | null;
};

export type BlogPost = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  coverImage: string | null;
  status: "draft" | "published";
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
};
export type BlogInput = Pick<BlogPost, "title" | "slug" | "excerpt" | "content" | "coverImage" | "status">;

export type RegionLevel = "country" | "state" | "city";
export type RegionItem = { key: string; label: string; value: number };
export type RegionStats = { level: RegionLevel; country: string | null; items: RegionItem[]; checkedAt: string };

export type Review = {
  id: string;
  rating: number;
  text: string;
  name: string;
  image: string | null;
  productName: string | null;
  verified: boolean;
  likes: number;
  liked: boolean;
  reply: { text: string; at: string } | null;
  createdAt: string;
};
export type ReviewSummary = { average: number; count: number; breakdown: { stars: number; count: number }[] };
export type ReviewInput = { rating: number; text: string; name?: string; orderId?: string; orderToken?: string };
export type AdminReview = Review & { orderId: string | null; userId: string | null; hidden: boolean };

// Random id this browser keeps so each visitor can like a review once (signed-in users like as themselves).
const VOTER_KEY = "dataimplus-voter";
function voterId() {
  try {
    let id = localStorage.getItem(VOTER_KEY);
    if (!id) {
      id = Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, "0")).join("");
      localStorage.setItem(VOTER_KEY, id);
    }
    return id;
  } catch {
    return "";
  }
}

export type Traffic = { leftGb: number | null; left: string | null; used: string | null };

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { ...init, headers: { "Content-Type": "application/json", ...init?.headers } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Request failed (${res.status})`);
  return data as T;
}

export const api = {
  products: () => request<{ products: Product[] }>("/api/products").then((d) => d.products),

  createOrder: (input: ({ packageId: string; quantity?: number } | { productId: string; gb: number }) & { country?: string; state?: string; city?: string; name: string; email: string }) =>
    request<{ order: Order; accessToken: string }>("/api/orders", { method: "POST", body: JSON.stringify(input) }),

  regions: (level: RegionLevel, country?: string) =>
    request<RegionStats>(`/api/regions?level=${level}${country ? `&country=${encodeURIComponent(country)}` : ""}`),

  reviews: (sort: "new" | "top" = "new") =>
    request<{ reviews: Review[]; summary: ReviewSummary }>(`/api/reviews?sort=${sort}`, { headers: { "x-voter-id": voterId() } }),
  postReview: (input: ReviewInput) => request<{ review: Review }>("/api/reviews", { method: "POST", body: JSON.stringify(input) }).then((d) => d.review),
  likeReview: (id: string) =>
    request<{ likes: number; liked: boolean }>(`/api/reviews/${encodeURIComponent(id)}/like`, { method: "POST", headers: { "x-voter-id": voterId() } }),

  me: () => request<Me>("/api/me"),
  myOrders: () => request<{ orders: SavedOrder[] }>("/api/me/orders").then((d) => d.orders),
  invoice: (id: string, accessToken: string) => download(`/api/orders/${encodeURIComponent(id)}/invoice.pdf`, { "x-order-token": accessToken }),

  order: (id: string, accessToken: string) =>
    request<{ order: Order; traffic: Traffic | null }>(`/api/orders/${encodeURIComponent(id)}`, { headers: { "x-order-token": accessToken } }),
};

// ---------- Admin (needs the server's ADMIN_API_KEY) ----------

export type Who = { name: string; email: string; image: string | null; userId: string | null };
export type AdminOrder = Order & { who: Who | null; subuserId: number | null; error: string | null; userId: string | null; stockHeld: boolean };

export type AdminCustomer = {
  id: string; name: string; email: string; image: string | null; userId: string | null; registered: boolean; signedUpAt: string | null;
  orders: number; paidOrders: number; spent: number; gb: number; firstOrderAt: string | null; lastOrderAt: string | null;
};

export type AdminStats = {
  revenue: { total: number; today: number; week: number; month: number };
  orders: { total: number; sales: number; reserved: number; paid: number; active: number; failed: number; expired: number; cancelled: number; unpaidCancelled: number };
  customers: { total: number; registered: number; buyers: number };
  gbSold: number;
  averageOrder: number;
  conversion: number | null;
  daily: { date: string; revenue: number; orders: number }[];
  topProducts: { name: string; revenue: number; orders: number; gb: number }[];
  topCustomers: AdminCustomer[];
};

export type ActivityType =
  | "order.created" | "order.paid" | "order.activated" | "order.failed" | "order.cancelled" | "order.reservation_expired" | "order.expired"
  | "product.added" | "product.removed" | "product.updated" | "package.added" | "package.removed" | "package.updated"
  | "review.created" | "customer.signup" | "admin.added" | "admin.removed" | "admin.signin" | "admin.test";
export type AdminRole = "super" | "admin";
export type Me = { signedIn: boolean; isAdmin: boolean; role: AdminRole | null; wallet: { balance: number; currency: "USD" } };
export type AdminMe = { email: string | null; name: string; image: string | null; role: AdminRole; via: "key" | "google" };
export type AdminListEntry = { email: string; role: AdminRole; addedBy: string | null; addedAt: string | null; name: string | null; image: string | null; joined: boolean };
export type Activity = { id: string; at: string; type: ActivityType; message: string; ref: string | null; notify: boolean; who?: Who | null };

// Saves a PDF (or any file) the API returns, keeping auth in headers rather than the URL.
async function download(path: string, headers: Record<string, string>) {
  const res = await fetch(path, { headers });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error((data as { error?: string }).error ?? `Download failed (${res.status})`);
  }
  const name = res.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1] ?? "invoice.pdf";
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

// Live admin events (Server-Sent Events read with fetch, so the key stays in a header).
export function adminEvents(key: string, onActivity: (a: Activity) => void, onStatus: (connected: boolean) => void) {
  const ctrl = new AbortController();
  let retry: ReturnType<typeof setTimeout> | undefined;
  async function connect() {
    try {
      const res = await fetch("/api/admin/events", { headers: { "x-admin-key": key }, signal: ctrl.signal, cache: "no-store" });
      if (!res.ok || !res.body) throw new Error(String(res.status));
      onStatus(true);
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += value;
        let cut;
        while ((cut = buf.indexOf("\n\n")) >= 0) {
          const frame = buf.slice(0, cut);
          buf = buf.slice(cut + 2);
          const event = frame.match(/^event: (.+)$/m)?.[1];
          const data = frame.match(/^data: (.+)$/m)?.[1];
          if (event === "activity" && data) onActivity(JSON.parse(data) as Activity);
        }
      }
    } catch {
      if (ctrl.signal.aborted) return;
    }
    onStatus(false);
    if (!ctrl.signal.aborted) retry = setTimeout(connect, 3000);
  }
  connect();
  return () => { ctrl.abort(); clearTimeout(retry); };
}

function admin<T>(key: string, path: string, init?: RequestInit) {
  return request<T>(`/api/admin${path}`, { ...init, headers: { "x-admin-key": key, ...init?.headers } });
}

export const adminApi = {
  // key "session": no admin key; the Google sign-in cookie is used instead.
  notifyTest: (key: string) => admin<{ ok: true }>(key, "/notify-test", { method: "POST" }),
  me: (key: string) => admin<{ admin: AdminMe }>(key, "/me").then((d) => d.admin),
  admins: (key: string) => admin<{ admins: AdminListEntry[] }>(key, "/admins").then((d) => d.admins),
  addAdmin: (key: string, email: string) => admin<{ ok: true }>(key, "/admins", { method: "POST", body: JSON.stringify({ email }) }),
  removeAdmin: (key: string, email: string) => admin<{ ok: true }>(key, `/admins/${encodeURIComponent(email)}`, { method: "DELETE" }),
  products: (key: string) => admin<{ products: Product[] }>(key, "/products").then((d) => d.products),
  saveProducts: (key: string, products: Product[]) =>
    admin<{ products: Product[] }>(key, "/products", { method: "PUT", body: JSON.stringify({ products }) }).then((d) => d.products),
  orders: (key: string, q = "") => admin<{ orders: AdminOrder[] }>(key, `/orders${q ? `?q=${encodeURIComponent(q)}` : ""}`).then((d) => d.orders),
  fulfill: (key: string, id: string) => admin<{ order: AdminOrder }>(key, `/orders/${encodeURIComponent(id)}/fulfill`, { method: "POST" }).then((d) => d.order),
  confirmPayment: (key: string, id: string) => admin<{ order: AdminOrder }>(key, `/orders/${encodeURIComponent(id)}/confirm-payment`, { method: "POST" }).then((d) => d.order),
  cancelOrder: (key: string, id: string) => admin<{ order: AdminOrder }>(key, `/orders/${encodeURIComponent(id)}/cancel`, { method: "POST" }).then((d) => d.order),
  invoice: (key: string, id: string) => download(`/api/admin/orders/${encodeURIComponent(id)}/invoice.pdf`, { "x-admin-key": key }),
  stats: (key: string, days = 30, q = "") => admin<AdminStats>(key, `/stats?days=${days}&q=${encodeURIComponent(q)}`),
  customers: (key: string) => admin<{ customers: AdminCustomer[] }>(key, "/customers").then((d) => d.customers),
  activity: (key: string, limit = 300, q = "") => admin<{ activity: Activity[] }>(key, `/activity?limit=${limit}&q=${encodeURIComponent(q)}`).then((d) => d.activity),
  balance: (key: string) => admin<{ balance: number }>(key, "/balance"),
  blogs: (key: string) => admin<{ posts: BlogPost[] }>(key, "/blogs").then((d) => d.posts),
  createBlog: (key: string, input: BlogInput) => admin<{ post: BlogPost }>(key, "/blogs", { method: "POST", body: JSON.stringify(input) }).then((d) => d.post),
  updateBlog: (key: string, id: string, input: BlogInput) =>
    admin<{ post: BlogPost }>(key, `/blogs/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(input) }).then((d) => d.post),
  deleteBlog: (key: string, id: string) => admin<{ ok: true }>(key, `/blogs/${encodeURIComponent(id)}`, { method: "DELETE" }),
  reviews: (key: string) => admin<{ reviews: AdminReview[]; summary: ReviewSummary }>(key, "/reviews"),
  updateReview: (key: string, id: string, patch: { reply?: string | null; hidden?: boolean }) =>
    admin<{ review: AdminReview }>(key, `/reviews/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(patch) }).then((d) => d.review),
  deleteReview: (key: string, id: string) => admin<{ ok: true }>(key, `/reviews/${encodeURIComponent(id)}`, { method: "DELETE" }),
};

// Orders this browser placed: id + access token, newest first.
const ORDERS_KEY = "dataimplus-orders";
export type SavedOrder = { id: string; accessToken: string };

export function savedOrders(): SavedOrder[] {
  try {
    const list = JSON.parse(localStorage.getItem(ORDERS_KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((o) => o && typeof o.id === "string" && typeof o.accessToken === "string") : [];
  } catch {
    return [];
  }
}

export function saveOrder(order: SavedOrder) {
  localStorage.setItem(ORDERS_KEY, JSON.stringify([order, ...savedOrders().filter((o) => o.id !== order.id)]));
}
