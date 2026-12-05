"use client";

import { useCallback, useEffect, useState } from "react";
import { adminApi, type Activity } from "@/lib/api";
import { activityIcon } from "./admin-live";
import { FilterBox, WhoChip } from "./admin-who";
import { when } from "./admin-orders";

const GROUPS = [
  { value: "all", label: "Everything" },
  { value: "order", label: "Orders & payments" },
  { value: "product", label: "Product log" },
  { value: "review", label: "Reviews" },
  { value: "customer", label: "Customers" },
  { value: "admin", label: "Admins" },
] as const;
type Group = (typeof GROUPS)[number]["value"];

const groupOf = (a: Activity): Group => (a.type.startsWith("order") ? "order" : a.type.startsWith("product") || a.type.startsWith("package") ? "product" : a.type.startsWith("review") ? "review" : a.type.startsWith("admin") ? "admin" : "customer");

export function ActivityTab({ adminKey, refreshKey, onOpenOrder, onOpenCustomer }: { adminKey: string; refreshKey: number; onOpenOrder: (id: string) => void; onOpenCustomer: (email: string) => void }) {
  const [items, setItems] = useState<Activity[] | null>(null);
  const [group, setGroup] = useState<Group>("all");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(() => {
    adminApi.activity(adminKey, 2000).then((a) => { setItems(a); setError(""); }).catch((e) => setError(e instanceof Error ? e.message : "Could not load."));
  }, [adminKey]);
  useEffect(load, [load, refreshKey]);

  const q = query.trim().toLowerCase();
  const shown = (items ?? []).filter((a) => (group === "all" || groupOf(a) === group) && (!q || [a.message, a.ref, a.who?.name, a.who?.email, a.who?.userId].some((v) => v?.toLowerCase().includes(q))));

  // Group by day for readability.
  const days = new Map<string, Activity[]>();
  for (const a of shown) {
    const d = new Date(a.at).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
    days.set(d, [...(days.get(d) ?? []), a]);
  }

  return (
    <section className="ad-card">
      <div className="ad-section-head">
        <div>
          <h2>History</h2>
          <p className="ad-muted">Every order, payment, cancellation, product change (added, removed, price, stock), review and sign-up.</p>
        </div>
        <FilterBox onChange={setQuery} placeholder="Search name, email, order ID…" value={query} />
      </div>
      <div className="ad-tabs">
        {GROUPS.map((g) => (
          <button className={group === g.value ? "is-on" : undefined} key={g.value} onClick={() => setGroup(g.value)} type="button">
            {g.label} <small>{(items ?? []).filter((a) => g.value === "all" || groupOf(a) === g.value).length}</small>
          </button>
        ))}
      </div>
      {error && <p className="ad-error" role="alert">{error}</p>}
      {!items ? <p className="ad-muted">Loading…</p> : shown.length === 0 ? <p className="ad-empty">Nothing here yet.</p> : (
        [...days.entries()].map(([day, list]) => (
          <div className="ad-day" key={day}>
            <h3>{day}</h3>
            <ul className="ad-feed">
              {list.map((a) => (
                <li key={a.id}>
                  <span className="ad-note-icon" aria-hidden="true">{activityIcon[a.type]}</span>
                  <span>
                    {a.ref?.startsWith("ord_") ? <button className="ad-link ad-feed-link" onClick={() => onOpenOrder(a.ref!)} type="button">{a.message}</button> : a.message}
                    <small>{when(a.at)}</small>
                  </span>
                  {a.who !== undefined && groupOf(a) !== "product" && !(groupOf(a) === "admin" && !a.who) && <span className="ad-feed-who"><WhoChip compact onOpen={onOpenCustomer} who={a.who} /></span>}
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
    </section>
  );
}
