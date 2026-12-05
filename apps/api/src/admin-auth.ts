// Is the signed-in person an admin? Google sign-in with an admin email, and a session opened after
// that Google account was linked (so a session someone opened with a password earlier does not count).
import type { Request } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { adminRole, type AdminRole } from "./admins.js";
import { auth } from "./auth.js";

export type AdminUser = { email: string | null; name: string; image: string | null; role: AdminRole; via: "key" | "google" };

export async function sessionAdmin(req: Request): Promise<(AdminUser & { userId: string; sessionId: string }) | null> {
  try {
    const headers = fromNodeHeaders(req.headers);
    const session = await auth.api.getSession({ headers });
    const role = session?.user.emailVerified ? adminRole(session.user.email) : null;
    if (!session || !role) return null;
    const accounts = await auth.api.listUserAccounts({ headers });
    const google = accounts.find((a) => a.providerId === "google");
    if (!google || Date.parse(String(session.session.createdAt)) < Date.parse(String(google.createdAt)) - 5_000) return null;
    return { email: session.user.email.toLowerCase(), name: session.user.name, image: session.user.image ?? null, role, via: "google", userId: session.user.id, sessionId: session.session.id };
  } catch (err) {
    console.error("Admin session check failed:", err);
    return null;
  }
}
