// Loads apps/api/.env when present (Node 20.12+). Real environment variables win.
try {
  process.loadEnvFile();
} catch {
  /* no .env file */
}

function num(name: string, fallback: number) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

export const config = {
  port: num("PORT", 4000),
  resellerBaseUrl: process.env.RESELLER_BASE_URL ?? "https://api.dataimpulse.com/reseller",
  resellerLogin: process.env.RESELLER_API_LOGIN ?? "",
  resellerPassword: process.env.RESELLER_API_PASSWORD ?? "",
  adminApiKey: process.env.ADMIN_API_KEY ?? "",
  // Google accounts that are always admins (comma separated). They can add more admins from the panel.
  superAdminEmails: (process.env.SUPER_ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean),
  proxyHost: process.env.PROXY_HOST ?? "gw.dataimpulse.com",
  proxyPort: num("PROXY_PORT", 823),
  defaultThreads: Math.min(num("DEFAULT_THREADS", 100), 2000),
  dataFile: process.env.ORDERS_FILE ?? "data/orders.json",
  productsFile: process.env.PRODUCTS_FILE ?? "data/products.json",
  blogsFile: process.env.BLOGS_FILE ?? "data/blogs.json",
  reviewsFile: process.env.REVIEWS_FILE ?? "data/reviews.json",
  activityFile: process.env.ACTIVITY_FILE ?? "data/activity.json",
  // Shown on invoices
  invoiceCompany: process.env.INVOICE_COMPANY ?? "Dataimplus",
  invoiceDetails: process.env.INVOICE_DETAILS ?? "Official DataImpulse reseller · an ipdokan site",
  invoiceEmail: process.env.INVOICE_EMAIL ?? "",
  // Live region availability (DataImpulse User API, Basic auth with a proxy plan login)
  poolStatsUrl: process.env.POOL_STATS_URL ?? "https://gw.dataimpulse.com:777/api/pool_stats_with_parameters",
  poolStatsLogin: process.env.POOL_STATS_LOGIN ?? "",
  poolStatsPassword: process.env.POOL_STATS_PASSWORD ?? "",
  // MongoDB (all data). Empty: JSON files in data/ and SQLite for accounts.
  mongoUri: process.env.MONGODB_URI ?? "",
  mongoDb: process.env.MONGODB_DB ?? "dataimplus",
  // Customer accounts (Better Auth)
  siteUrl: (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  authSecret: process.env.BETTER_AUTH_SECRET ?? "",
  authDbFile: process.env.AUTH_DB_FILE ?? "data/auth.db",
  googleClientId: process.env.GOOGLE_CLIENT_ID ?? "",
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
};
