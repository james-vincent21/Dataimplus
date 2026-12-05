"use client";

import { useCallback, useEffect, useState } from "react";
import { adminApi, type AdminCustomer, type AdminOrder } from "@/lib/api";
import { Avatar } from "../avatar";
import { money, OrderActions, StatusBadge, useNow, when } from "./admin-orders";
import { FilterBox } from "./admin-who";

function message(e: unknown) {
  return e instanceof Error ? e.message : "Something went wrong.";
}

function CustomerDetail({ adminKey, customer, orders, onBack, onChange }: { adminKey: string; customer: AdminCustomer; orders: AdminOrder[]; onBack: () => void; onChange: (o: AdminOrder) => void }) {
  const now = useNow();
  const mine = orders.filter((o) => o.customer?.email.toLowerCase() === customer.email);
  return (
    <section className="ad-card">
      <button className="ad-link" onClick={onBack} type="button">← All customers</button>
      <div className="ad-customer-head">
        <Avatar className="ad-avatar" image={customer.image} name={customer.name || customer.email} />
        <div>
          <h2>{customer.name || "No name"}</h2>
          <p className="ad-muted">{customer.email} · {customer.registered ? `Account since ${when(customer.signedUpAt)}` : "Guest checkout (no account)"}</p>
        </div>
      </div>
      <div className="ad-kpis ad-kpis-sm">
        <div className="ad-kpi"><span>Total spent</span><strong>{money(customer.spent)}</strong></div>
        <div className="ad-kpi"><span>Paid orders</span><strong>{customer.paidOrders}</strong><small>of {customer.orders} placed</small></div>
        <div className="ad-kpi"><span>Traffic bought</span><strong>{customer.gb} GB</strong></div>
        <div className="ad-kpi"><span>Customer since</span><strong className="ad-kpi-date">{when(customer.firstOrderAt ?? customer.signedUpAt)}</strong></div>
      </div>
      <h3 className="ad-sub">Purchase history</h3>
      {mine.length === 0 ? <p className="ad-empty">No orders yet.</p> : (
        <div className="ad-table-wrap">
          <table className="ad-table">
            <thead><tr><th>Order / invoice</th><th>Product</th><th>Total</th><th>Status</th><th>Code</th><th>Placed</th><th /></tr></thead>
            <tbody>
              {mine.map((o) => (
                <tr key={o.id}>
                  <td><code>{o.id}</code>{o.invoiceNumber && <small>{o.invoiceNumber}</small>}</td>
                  <td>{o.productName}<small>{o.gb} GB{o.bonusGb ? ` + ${o.bonusGb} bonus` : ""}</small></td>
                  <td><strong>{money(o.total)}</strong></td>
                  <td><StatusBadge now={now} order={o} /></td>
                  <td>{o.paymentCode ? <code className="ad-code">{o.paymentCode}</code> : "—"}</td>
                  <td>{when(o.createdAt)}</td>
                  <td><OrderActions adminKey={adminKey} onChange={onChange} order={o} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function CustomersTab({ adminKey, refreshKey, focusEmail, onFocusDone }: { adminKey: string; refreshKey: number; focusEmail?: string | null; onFocusDone: () => void }) {
  const [customers, setCustomers] = useState<AdminCustomer[] | null>(null);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "buyers" | "registered" | "guests">("all");
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => { if (focusEmail) { setOpenId(focusEmail.toLowerCase()); onFocusDone(); } }, [focusEmail, onFocusDone]);

  const load = useCallback(() => {
    Promise.all([adminApi.customers(adminKey), adminApi.orders(adminKey)])
      .then(([c, o]) => { setCustomers(c); setOrders(o); setError(""); })
      .catch((e) => setError(message(e)));
  }, [adminKey]);
  useEffect(load, [load, refreshKey]);

  const open = customers?.find((c) => c.id === openId);
  if (open) return <CustomerDetail adminKey={adminKey} customer={open} onBack={() => setOpenId(null)} onChange={(u) => { setOrders((l) => l.map((x) => (x.id === u.id ? u : x))); load(); }} orders={orders} />;

  const q = query.trim().toLowerCase();
  const shown = (customers ?? []).filter((c) =>
    (filter === "all" || (filter === "buyers" ? c.paidOrders > 0 : filter === "registered" ? c.registered : !c.registered)) &&
    (!q || c.name.toLowerCase().includes(q) || c.email.includes(q) || (c.userId ?? "").toLowerCase().includes(q)));

  function exportCsv() {
    const rows = [["Name", "Email", "Account", "Orders", "Paid orders", "Spent (USD)", "GB", "First order", "Last order"],
      ...shown.map((c) => [c.name, c.email, c.registered ? "yes" : "guest", c.orders, c.paidOrders, c.spent, c.gb, c.firstOrderAt ?? "", c.lastOrderAt ?? ""])];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    Object.assign(document.createElement("a"), { href: url, download: "customers.csv" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  return (
    <section className="ad-card">
      <div className="ad-section-head">
        <div>
          <h2>Customers</h2>
          <p className="ad-muted">Everyone who placed an order or created an account. Open one to see what they bought.</p>
        </div>
        <div className="ad-row">
          <FilterBox onChange={setQuery} placeholder="Search name, email or account ID…" value={query} />
          <button className="ad-btn" disabled={!shown.length} onClick={exportCsv} type="button">Export CSV</button>
        </div>
      </div>
      <div className="ad-tabs">
        {([["all", "All"], ["buyers", "Paying"], ["registered", "With account"], ["guests", "Guests"]] as const).map(([v, l]) => (
          <button className={filter === v ? "is-on" : undefined} key={v} onClick={() => setFilter(v)} type="button">{l}</button>
        ))}
      </div>
      {error && <p className="ad-error" role="alert">{error}</p>}
      {!customers ? <p className="ad-muted">Loading…</p> : shown.length === 0 ? <p className="ad-empty">No customers yet.</p> : (
        <div className="ad-table-wrap">
          <table className="ad-table ad-table-click">
            <thead><tr><th>Customer</th><th>Account</th><th>Orders</th><th>Spent</th><th>Traffic</th><th>Last order</th></tr></thead>
            <tbody>
              {shown.map((c) => (
                <tr key={c.id} onClick={() => setOpenId(c.id)}>
                  <td><div className="ad-person"><Avatar className="ad-avatar ad-avatar-sm" image={c.image} name={c.name || c.email} /><div><button className="ad-link" type="button">{c.name || "No name"}</button><small>{c.email}</small></div></div></td>
                  <td>{c.registered ? <span className="ad-pill ad-pill-ok">Account</span> : <span className="ad-pill">Guest</span>}</td>
                  <td>{c.paidOrders} paid<small>{c.orders} placed</small></td>
                  <td><strong>{money(c.spent)}</strong></td>
                  <td>{c.gb} GB</td>
                  <td>{when(c.lastOrderAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
