"use client";

import { useCallback, useEffect, useState } from "react";
import { adminApi, type AdminOrder } from "@/lib/api";
import { FilterBox, WhoChip } from "./admin-who";

export const orderStatusLabel: Record<AdminOrder["status"], string> = {
  pending_payment: "Reserved · awaiting payment", paid: "Paid · not activated", active: "Active", failed: "Activation failed", expired: "Expired", cancelled: "Cancelled",
};
const FILTERS: { value: "all" | AdminOrder["status"]; label: string }[] = [
  { value: "all", label: "All" }, { value: "pending_payment", label: "Reserved" }, { value: "paid", label: "Paid" }, { value: "active", label: "Active" },
  { value: "failed", label: "Failed" }, { value: "cancelled", label: "Cancelled" }, { value: "expired", label: "Expired" },
];

export function money(n: number) {
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}
function message(e: unknown) {
  return e instanceof Error ? e.message : "Something went wrong.";
}
export function when(iso: string | null) {
  return iso ? new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" }) : "—";
}

// Re-renders every second so reservation countdowns move.
export function useNow(active = true) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

export function Countdown({ until, now }: { until: string; now: number }) {
  const left = Math.max(0, Date.parse(until) - now);
  const m = Math.floor(left / 60000);
  const s = Math.floor((left % 60000) / 1000);
  return <span className={`ad-countdown${left < 5 * 60000 ? " is-low" : ""}`}>⏱ {left ? `${m}:${String(s).padStart(2, "0")} left` : "releasing…"}</span>;
}

export function StatusBadge({ order, now }: { order: AdminOrder; now: number }) {
  return (
    <>
      <span className={`ad-status is-${order.status}`}>{orderStatusLabel[order.status]}</span>
      {order.status === "pending_payment" && order.reservedUntil && <Countdown now={now} until={order.reservedUntil} />}
      {order.status === "cancelled" && <small>{order.cancelReason === "unpaid_timeout" ? "Not paid within 20 min" : "Cancelled by admin"}</small>}
      {order.error && <small className="ad-error-text">{order.error}</small>}
      {order.expiresAt && order.status === "active" && <small>Until {new Date(order.expiresAt).toLocaleDateString()}</small>}
    </>
  );
}

export function OrderActions({ adminKey, order, onChange }: { adminKey: string; order: AdminOrder; onChange: (o: AdminOrder) => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function run(kind: string, fn: () => Promise<AdminOrder | void>, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(kind);
    setError("");
    try {
      const o = await fn();
      if (o) onChange(o);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(null);
    }
  }

  const canConfirm = !order.paidAt && (order.status === "pending_payment" || order.status === "cancelled");
  const canCancel = order.status === "pending_payment" || ((order.status === "paid" || order.status === "failed") && !order.subuserId);
  const canActivate = order.status === "paid" || order.status === "failed";

  return (
    <div className="ad-actions">
      {canConfirm && (
        <button className="ad-btn ad-btn-primary" disabled={!!busy} onClick={() => run("pay", () => adminApi.confirmPayment(adminKey, order.id),
          `Confirm payment for ${order.id}?\n\n${money(order.total)} from ${order.customer?.name ?? "the customer"}.${order.status === "cancelled" ? "\nThis order was cancelled; confirming takes the stock again." : ""}\n\nThis issues the invoice and the 12-character payment code.`)} type="button">
          {busy === "pay" ? "Confirming…" : "Confirm payment"}
        </button>
      )}
      {canActivate && (
        <button className="ad-btn ad-btn-primary" disabled={!!busy} onClick={() => run("activate", () => adminApi.fulfill(adminKey, order.id),
          `Activate ${order.id}?\n\nIt creates the proxy and adds ${order.gb + order.bonusGb} GB from your DataImpulse balance.`)} type="button">
          {busy === "activate" ? "Activating…" : order.status === "failed" ? "Retry activation" : "Activate proxy"}
        </button>
      )}
      {order.invoiceNumber && (
        <button className="ad-btn" disabled={!!busy} onClick={() => run("pdf", () => adminApi.invoice(adminKey, order.id))} type="button">{busy === "pdf" ? "Preparing…" : "Invoice PDF"}</button>
      )}
      {canCancel && (
        <button className="ad-btn ad-btn-danger" disabled={!!busy} onClick={() => run("cancel", () => adminApi.cancelOrder(adminKey, order.id),
          `Cancel ${order.id}?${order.paidAt ? "\n\nIt is already paid: refund the customer yourself." : ""}\nAny reserved stock goes back.`)} type="button">
          {busy === "cancel" ? "Cancelling…" : "Cancel"}
        </button>
      )}
      {error && <p className="ad-error" role="alert">{error}</p>}
    </div>
  );
}

function location(o: AdminOrder) {
  const region = o.city ?? o.state;
  return region ? `${region}, ${o.country?.toUpperCase()}` : o.country ? o.country.toUpperCase() : "Any country";
}

export function OrdersTab({ adminKey, refreshKey, focusId, onOpenCustomer }: { adminKey: string; refreshKey: number; focusId?: string | null; onOpenCustomer: (email: string) => void }) {
  const [orders, setOrders] = useState<AdminOrder[] | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<"all" | AdminOrder["status"]>("all");
  const [query, setQuery] = useState(focusId ?? "");
  const now = useNow();

  useEffect(() => { if (focusId) { setQuery(focusId); setFilter("all"); } }, [focusId]);

  const load = useCallback(() => {
    adminApi.orders(adminKey).then((o) => { setOrders(o); setError(""); }).catch((e) => setError(message(e)));
  }, [adminKey]);
  useEffect(load, [load, refreshKey]);

  const q = query.trim().toLowerCase();
  const shown = (orders ?? []).filter((o) => (filter === "all" || o.status === filter) && (!q || [o.id, o.invoiceNumber, o.paymentCode, o.customer?.name, o.customer?.email, o.who?.name, o.who?.email, o.who?.userId].some((v) => v?.toLowerCase().includes(q))));
  const count = (s: AdminOrder["status"]) => (orders ?? []).filter((o) => o.status === s).length;
  const replace = (u: AdminOrder) => setOrders((list) => list!.map((x) => (x.id === u.id ? u : x)));

  return (
    <section className="ad-card">
      <div className="ad-section-head">
        <div>
          <h2>Orders</h2>
          <p className="ad-muted">New orders hold their stock for 20 minutes. Confirm the payment to issue the invoice and code, or cancel to return the stock.</p>
        </div>
        <div className="ad-row">
          <FilterBox onChange={setQuery} placeholder="Search name, email, order ID, invoice, code…" value={query} />
          <button className="ad-btn" onClick={load} type="button">Refresh</button>
        </div>
      </div>
      <div className="ad-tabs">
        {FILTERS.map((f) => (
          <button className={filter === f.value ? "is-on" : undefined} key={f.value} onClick={() => setFilter(f.value)} type="button">
            {f.label} <small>{f.value === "all" ? orders?.length ?? 0 : count(f.value)}</small>
          </button>
        ))}
      </div>
      {error && <p className="ad-error" role="alert">{error}</p>}
      {!orders ? <p className="ad-muted">Loading…</p> : shown.length === 0 ? <p className="ad-empty">No orders match.</p> : (
        <div className="ad-table-wrap">
          <table className="ad-table">
            <thead><tr><th>Order / invoice</th><th>Customer</th><th>Product</th><th>Total</th><th>Status</th><th>Payment code</th><th>Placed</th><th /></tr></thead>
            <tbody>
              {shown.map((o) => (
                <tr className={focusId === o.id ? "is-focus" : undefined} key={o.id}>
                  <td><code>{o.id}</code>{o.invoiceNumber && <small>{o.invoiceNumber}</small>}{o.subuserId && <small>Sub-user {o.subuserId}</small>}</td>
                  <td><WhoChip onOpen={onOpenCustomer} who={o.who} /></td>
                  <td>{o.productName}<small>{o.gb} GB{o.bonusGb ? ` + ${o.bonusGb} bonus` : ""} · {o.packageId === "custom" ? "custom" : `${o.packageId}${o.quantity > 1 ? ` × ${o.quantity}` : ""}`}</small><small>{location(o)}</small></td>
                  <td><strong>{money(o.total)}</strong></td>
                  <td><StatusBadge now={now} order={o} /></td>
                  <td>{o.paymentCode ? <code className="ad-code">{o.paymentCode}</code> : <span className="ad-muted">—</span>}</td>
                  <td>{when(o.createdAt)}{o.paidAt && <small>Paid {when(o.paidAt)}</small>}</td>
                  <td><OrderActions adminKey={adminKey} onChange={replace} order={o} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
