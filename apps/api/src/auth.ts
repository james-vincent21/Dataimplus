// Customer accounts (Better Auth). Users, sessions and linked Google accounts live in MongoDB
// (collections user, session, account, verification), or in SQLite when MONGODB_URI is not set.
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { getMigrations } from "better-auth/db/migration";
import { logActivity } from "./activity.js";
import { adminRole } from "./admins.js";
import { config } from "./config.js";
import { db as mongoDb, mongo } from "./db.js";


export const googleConfigured = () => Boolean(config.googleClientId && config.googleClientSecret);

function sqlite() {
  const dbFile = resolve(config.authDbFile);
  mkdirSync(dirname(dbFile), { recursive: true });
  return new DatabaseSync(dbFile);
}
const sql = mongoDb ? null : sqlite();

const options = {
  // The browser reaches the API through the website (Next forwards /api/*), so the site's URL is the base.
  baseURL: config.siteUrl,
  basePath: "/api/auth",
  secret: config.authSecret || undefined,
  trustedOrigins: [config.siteUrl],
  // Behind nginx the visitor's address arrives in X-Real-IP (nginx sets it, so visitors cannot fake it).
  // Without this every visitor would share one rate-limit bucket.
  advanced: { ipAddress: { ipAddressHeaders: ["x-real-ip"] } },
  database: mongoDb ? mongodbAdapter(mongoDb, { client: mongo! }) : sql!,
  emailAndPassword: { enabled: true, minPasswordLength: 8 },
  socialProviders: googleConfigured()
    ? { google: { clientId: config.googleClientId, clientSecret: config.googleClientSecret, prompt: "select_account" } }
    : {},
  account: { accountLinking: { enabled: true, trustedProviders: ["google"] } },
  // Admin emails sign in with Google only: a password can be set by anyone who types the address.
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      const guarded = ["/sign-in/email", "/sign-up/email", "/change-email"];
      const email = (ctx.body as { email?: unknown; newEmail?: unknown } | undefined);
      if (guarded.includes(ctx.path) && (adminRole(email?.email) || adminRole(email?.newEmail))) {
        throw new APIError("FORBIDDEN", { message: "This is an admin account. Please continue with Google." });
      }
    }),
  },
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          await refreshAccounts();
          logActivity("customer.signup", `New account: ${user.name || user.email} (${user.email})`, user.id);
        },
      },
      update: { after: async () => void (await refreshAccounts()) },
    },
  },
} satisfies BetterAuthOptions;

export type AccountRow = { id: string; name: string; email: string; image: string | null; createdAt: string };

// Profile photos come from Google (or another provider); only plain https URLs are passed on.
function safeImage(v: unknown) {
  return typeof v === "string" && /^https:\/\/[^\s"'<>]+$/.test(v) ? v : null;
}

// Account id -> profile photo URL.
export function accountImages() {
  return new Map(listAccounts().filter((a) => a.image).map((a) => [a.id, a.image!]));
}

const toRow = (r: Record<string, unknown>): AccountRow => ({
  id: String(r.id ?? r._id),
  name: String(r.name ?? ""),
  email: String(r.email ?? ""),
  image: safeImage(r.image),
  createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : typeof r.createdAt === "number" ? new Date(r.createdAt).toISOString() : String(r.createdAt ?? ""),
});

// Accounts are read often (admin lists, review photos), so a copy is kept in memory.
// It is refreshed at startup, on sign-up / profile change, before admin requests and every minute.
let accounts: AccountRow[] = [];

export async function refreshAccounts() {
  try {
    if (mongoDb) {
      const docs = await mongoDb.collection("user").find({}, { projection: { name: 1, email: 1, image: 1, createdAt: 1 } }).sort({ createdAt: -1 }).toArray();
      accounts = docs.map((d) => toRow(d));
    } else {
      accounts = (sql!.prepare("SELECT id, name, email, image, createdAt FROM user ORDER BY createdAt DESC").all() as Record<string, unknown>[]).map(toRow);
    }
  } catch (err) {
    console.error("Could not list accounts:", err);
  }
  return accounts;
}
setInterval(() => void refreshAccounts(), 60_000).unref();

// Registered customers, for the admin's customer list.
export function listAccounts(): AccountRow[] {
  return accounts;
}

export const auth = betterAuth(options);

// Creates or updates the auth tables. Safe to run on every start.
export async function migrateAuth() {
  if (mongoDb) return; // MongoDB needs no schema
  const { runMigrations } = await getMigrations(options);
  await runMigrations();
}
