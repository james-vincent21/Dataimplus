"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { adminApi, type AdminListEntry, type AdminMe } from "@/lib/api";
import { Avatar } from "../avatar";
import { when } from "./admin-orders";

// Admin team: super admins (from the server's .env) and admins added here by email.
// Added people open /admin by signing in with that Google account.
export function AdminsTab({ adminKey, me }: { adminKey: string; me: AdminMe | null }) {
  const [list, setList] = useState<AdminListEntry[] | null>(null);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const canManage = me?.role === "super";

  const load = useCallback(() => {
    adminApi.admins(adminKey).then((a) => { setList(a); setError(""); }).catch((e) => setError(e instanceof Error ? e.message : "Could not load."));
  }, [adminKey]);
  useEffect(load, [load]);

  async function add(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNote("");
    try {
      await adminApi.addAdmin(adminKey, email.trim());
      setNote(`${email.trim()} is now an admin. They open /admin and choose “Continue with Google” with that account.`);
      setEmail("");
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(a: AdminListEntry) {
    if (!confirm(`Remove ${a.email} as an admin? They lose access straight away.`)) return;
    setError("");
    setNote("");
    try {
      await adminApi.removeAdmin(adminKey, a.email);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove.");
    }
  }

  return (
    <section className="ad-card">
      <div className="ad-section-head">
        <div>
          <h2>Admins</h2>
          <p className="ad-muted">People who can open this panel. They sign in with Google using the email listed here.</p>
        </div>
      </div>

      {canManage ? (
        <form className="ad-admin-add" onSubmit={add}>
          <input aria-label="Email of the new admin" autoComplete="off" className="ad-input" onChange={(e) => setEmail(e.target.value)} placeholder="name@gmail.com" required type="email" value={email} />
          <button className="ad-btn ad-btn-primary" disabled={busy || !email.trim()} type="submit">{busy ? "Adding…" : "Add admin"}</button>
        </form>
      ) : (
        <p className="ad-muted">Only a super admin can add or remove admins.</p>
      )}
      {note && <p className="ad-ok" role="status">{note}</p>}
      {error && <p className="ad-error" role="alert">{error}</p>}

      {!list ? <p className="ad-muted">Loading…</p> : (
        <div className="ad-table-wrap">
          <table className="ad-table">
            <thead><tr><th>Person</th><th>Role</th><th>Added</th><th aria-label="Actions" /></tr></thead>
            <tbody>
              {list.map((a) => (
                <tr key={a.email}>
                  <td>
                    <span className="ad-who">
                      <Avatar className="ad-avatar ad-avatar-xs" image={a.image} name={a.name || a.email} />
                      <span className="ad-who-text">
                        <strong>{a.name || a.email}{a.email === me?.email ? " (you)" : ""}</strong>
                        {a.name && <small>{a.email}</small>}
                        {!a.joined && <small>Has not signed in yet</small>}
                      </span>
                    </span>
                  </td>
                  <td><span className={`ad-role is-${a.role}`}>{a.role === "super" ? "Super admin" : "Admin"}</span></td>
                  <td>{a.addedAt ? <>{when(a.addedAt)}<small>by {a.addedBy}</small></> : <small>Set in server .env</small>}</td>
                  <td className="ad-right">
                    {canManage && a.role !== "super" && a.email !== me?.email && <button className="ad-btn ad-btn-danger" onClick={() => remove(a)} type="button">Remove</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
