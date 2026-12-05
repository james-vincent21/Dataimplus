// Who may open the admin panel.
//   super admin  emails in SUPER_ADMIN_EMAILS (.env). Can add and remove admins. Cannot be removed from the panel.
//   admin        added by a super admin, by email (MongoDB collection "admins").
// Both sign in with Google (Better Auth); email/password sign-in is refused for admin emails, so only
// the person who owns the Google account gets in. The ADMIN_API_KEY still works and counts as super admin.
import { config } from "./config.js";
import { mongoStore } from "./db.js";

export type AdminRole = "super" | "admin";
export type AdminEntry = { id: string; email: string; addedBy: string; addedAt: string };

const store = mongoStore<AdminEntry>("admins", "data/admins.json");
let added: AdminEntry[] = [];

export async function loadAdmins() {
  added = (await store.load()) ?? [];
}

export const normEmail = (email: unknown) => (typeof email === "string" ? email.trim().toLowerCase() : "");
const isEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 200;

export function adminRole(email: unknown): AdminRole | null {
  const e = normEmail(email);
  if (!e) return null;
  if (config.superAdminEmails.includes(e)) return "super";
  return added.some((a) => a.email === e) ? "admin" : null;
}

export function listAdmins() {
  return [
    ...config.superAdminEmails.map((email) => ({ email, role: "super" as const, addedBy: null, addedAt: null })),
    ...added.filter((a) => !config.superAdminEmails.includes(a.email)).map((a) => ({ email: a.email, role: "admin" as const, addedBy: a.addedBy, addedAt: a.addedAt })),
  ];
}

export function addAdmin(email: unknown, by: string): string | AdminEntry {
  const e = normEmail(email);
  if (!isEmail(e)) return "Enter a valid email address.";
  if (adminRole(e)) return "This email is already an admin.";
  const entry: AdminEntry = { id: e, email: e, addedBy: by, addedAt: new Date().toISOString() };
  added = [...added, entry];
  store.save(added);
  return entry;
}

export function removeAdmin(email: unknown): string | null {
  const e = normEmail(email);
  if (config.superAdminEmails.includes(e)) return "A super admin is set in the server's .env and cannot be removed here.";
  if (!added.some((a) => a.email === e)) return "Not an admin.";
  added = added.filter((a) => a.email !== e);
  store.save(added);
  return null;
}
