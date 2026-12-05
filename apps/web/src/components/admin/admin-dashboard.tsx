"use client";

import { useCallback, useEffect, useState } from "react";
import { adminApi, type Activity, type AdminOrder, type AdminStats } from "@/lib/api";
import { Avatar } from "../avatar";
import { activityIcon, timeAgo } from "./admin-live";
import { FilterBox, WhoChip } from "./admin-who";
import { money, OrderActions, StatusBadge, useNow } from "./admin-orders";

function message(e: unknown) {
  return e instanceof Error ? e.message : "Something went wrong.";
}
const shortDate = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

// Daily revenue: one series, so no legend; hover any day for its numbers.
function RevenueChart({ daily }: { daily: AdminStats["daily"] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 720, H = 220, L = 44, B = 26, T = 12;
  const max = Math.max(...daily.map((d) => d.revenue), 1);
  const step = niceStep(max);
  const top = Math.ceil(max / step) * step;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const plotW = W - L - 8;
  const slot = plotW / daily.length;
  const barW = Math.min(44, Math.max(3, slot - 2)); // 2px gap between bars, never wider than 44
  const y = (v: number) => T + (H - T - B) * (1 - v / top);
  const h = hover !== null ? daily[hover] : null;
  const labelEvery = Math.ceil(daily.length / 8);

  return (
    <div className="ad-chart">
      <svg aria-label="Revenue per day" role="img" viewBox={`0 0 ${W} ${H}`} onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line className="ad-grid-line" x1={L} x2={W - 8} y1={y(t)} y2={y(t)} />
            <text className="ad-axis" textAnchor="end" x={L - 8} y={y(t) + 4}>{t >= 1000 ? `$${t / 1000}k` : `$${t}`}</text>
          </g>
        ))}
        {daily.map((d, i) => {
          const x = L + i * slot + (slot - barW) / 2;
          const bh = Math.max(0, H - B - y(d.revenue));
          const r = Math.min(4, barW / 2, bh);
          return (
            <g key={d.date}>
              {d.revenue > 0 && (
                <path className={`ad-bar${hover === i ? " is-on" : ""}`}
                  d={`M${x},${H - B} V${H - B - bh + r} Q${x},${H - B - bh} ${x + r},${H - B - bh} H${x + barW - r} Q${x + barW},${H - B - bh} ${x + barW},${H - B - bh + r} V${H - B} Z`} />
              )}
              {i % labelEvery === 0 && <text className="ad-axis" textAnchor="middle" x={x + barW / 2} y={H - 8}>{shortDate(d.date)}</text>}
              {/* Hit target: the whole column, bigger than the bar */}
              <rect fill="transparent" height={H - B - T} onMouseEnter={() => setHover(i)} width={slot} x={L + i * slot} y={T} />
            </g>
          );
        })}
        <line className="ad-baseline" x1={L} x2={W - 8} y1={H - B} y2={H - B} />
      </svg>
      {h && hover !== null && (
        <div className="ad-tooltip" style={{ left: `${((L + hover * slot + slot / 2) / W) * 100}%` }}>
          <strong>{shortDate(h.date)}</strong>
          <span>{money(h.revenue)} revenue</span>
          <span>{h.orders} paid order{h.orders === 1 ? "" : "s"}</span>
        </div>
      )}
    </div>
  );
}

function niceStep(max: number) {
  const raw = max / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
}

export function DashboardTab({ adminKey, refreshKey, onGo, onOpenCustomer }: { adminKey: string; refreshKey: number; onGo: (tab: "orders" | "customers" | "activity", ref?: string) => void; onOpenCustomer: (email: string) => void }) {
  const [days, setDays] = useState(30);
  const [filter, setFilter] = useState("");
  const [q, setQ] = useState(""); // filter, applied after typing pauses
  useEffect(() => {
    const t = setTimeout(() => setQ(filter.trim()), 300);
    return () => clearTimeout(t);
  }, [filter]);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [reserved, setReserved] = useState<AdminOrder[]>([]);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [error, setError] = useState("");
  const [table, setTable] = useState(false);
  const now = useNow(reserved.length > 0);

  const load = useCallback(() => {
    Promise.all([adminApi.stats(adminKey, days, q), adminApi.orders(adminKey, q), adminApi.activity(adminKey, 8, q)])
      .then(([s, o, a]) => { setStats(s); setReserved(o.filter((x) => x.status === "pending_payment" || x.status === "paid" || x.status === "failed")); setActivity(a); setError(""); })
      .catch((e) => setError(message(e)));
  }, [adminKey, days, q]);
  useEffect(load, [load, refreshKey]);

  if (!stats) return <section className="ad-card">{error ? <p className="ad-error">{error}</p> : <p className="ad-muted">Loading…</p>}</section>;
  const periodRevenue = stats.daily.reduce((n, d) => n + d.revenue, 0);
  const periodOrders = stats.daily.reduce((n, d) => n + d.orders, 0);
  const maxProduct = Math.max(...stats.topProducts.map((p) => p.revenue), 1);

  return (
    <>
      <div className="ad-dash-filter">
        <FilterBox onChange={setFilter} placeholder="Filter dashboard by customer name, email, account ID or order ID…" value={filter} />
        {q && <span className="ad-muted">Showing only what matches <b>“{q}”</b>: {stats.orders.total} order{stats.orders.total === 1 ? "" : "s"}, {stats.customers.total} customer{stats.customers.total === 1 ? "" : "s"}.</span>}
      </div>
      <div className="ad-kpis">
        <div className="ad-kpi is-hero"><span>Total earnings</span><strong>{money(stats.revenue.total)}</strong><small>{stats.orders.sales} paid order{stats.orders.sales === 1 ? "" : "s"}</small></div>
        <div className="ad-kpi"><span>Today</span><strong>{money(stats.revenue.today)}</strong><small>Last 7 days {money(stats.revenue.week)}</small></div>
        <div className="ad-kpi"><span>This month</span><strong>{money(stats.revenue.month)}</strong><small>Avg order {money(stats.averageOrder)}</small></div>
        <div className="ad-kpi"><span>Traffic sold</span><strong>{stats.gbSold.toLocaleString("en-US")} GB</strong><small>incl. bonus</small></div>
        <button className="ad-kpi is-link" onClick={() => onGo("customers")} type="button"><span>Customers</span><strong>{stats.customers.total}</strong><small>{stats.customers.buyers} paying · {stats.customers.registered} with account</small></button>
        <button className="ad-kpi is-link" onClick={() => onGo("orders")} type="button"><span>Waiting on you</span><strong>{stats.orders.reserved + stats.orders.paid + stats.orders.failed}</strong><small>{stats.orders.reserved} reserved · {stats.orders.paid} to activate · {stats.orders.failed} failed</small></button>
      </div>

      <section className="ad-card">
        <div className="ad-section-head">
          <div>
            <h2>Sales</h2>
            <p className="ad-muted">{money(periodRevenue)} from {periodOrders} paid order{periodOrders === 1 ? "" : "s"} in the last {days} days{stats.conversion !== null ? ` · ${stats.conversion}% of reservations get paid` : ""}.</p>
          </div>
          <div className="ad-row">
            <div className="ad-tabs">
              {[7, 30, 90].map((d) => <button className={days === d ? "is-on" : undefined} key={d} onClick={() => setDays(d)} type="button">{d} days</button>)}
            </div>
            <button className="ad-btn" onClick={() => setTable((t) => !t)} type="button">{table ? "Chart" : "Table"}</button>
          </div>
        </div>
        {table ? (
          <div className="ad-table-wrap"><table className="ad-table"><thead><tr><th>Date</th><th>Revenue</th><th>Paid orders</th></tr></thead>
            <tbody>{[...stats.daily].reverse().map((d) => <tr key={d.date}><td>{shortDate(d.date)}</td><td>{money(d.revenue)}</td><td>{d.orders}</td></tr>)}</tbody></table></div>
        ) : <RevenueChart daily={stats.daily} />}
      </section>

      <div className="ad-split">
        <section className="ad-card">
          <h2 className="ad-card-title">Best-selling products</h2>
          {stats.topProducts.length === 0 ? <p className="ad-empty">No paid orders yet.</p> : (
            <ul className="ad-hbars">
              {stats.topProducts.map((p) => (
                <li key={p.name}>
                  <div className="ad-hbar-label"><strong>{p.name}</strong><span>{money(p.revenue)} · {p.orders} order{p.orders === 1 ? "" : "s"} · {p.gb} GB</span></div>
                  <div className="ad-hbar"><span style={{ width: `${(p.revenue / maxProduct) * 100}%` }} /></div>
                </li>
              ))}
            </ul>
          )}
          {stats.topCustomers.length > 0 && (
            <>
              <h3 className="ad-sub">Top customers</h3>
              <ul className="ad-mini-list">
                {stats.topCustomers.map((c) => <li key={c.id}><span className="ad-person"><Avatar className="ad-avatar ad-avatar-sm" image={c.image} name={c.name || c.email} /><span>{c.name || c.email}<small>{c.email}</small></span></span><strong>{money(c.spent)}</strong></li>)}
              </ul>
            </>
          )}
        </section>

        <section className="ad-card">
          <div className="ad-section-head"><h2 className="ad-card-title">Recent activity</h2><button className="ad-link" onClick={() => onGo("activity")} type="button">See all →</button></div>
          <ul className="ad-feed">
            {activity.map((a) => (
              <li key={a.id}><span className="ad-note-icon" aria-hidden="true">{activityIcon[a.type]}</span><span>{a.message}<small>{timeAgo(a.at)}</small></span>{a.who && <span className="ad-feed-who"><WhoChip compact onOpen={onOpenCustomer} who={a.who} /></span>}</li>
            ))}
            {activity.length === 0 && <li className="ad-muted">Nothing yet.</li>}
          </ul>
        </section>
      </div>

      {reserved.length > 0 && (
        <section className="ad-card">
          <h2 className="ad-card-title">Needs action</h2>
          <div className="ad-table-wrap">
            <table className="ad-table">
              <thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Status</th><th /></tr></thead>
              <tbody>
                {reserved.map((o) => (
                  <tr key={o.id}>
                    <td><button className="ad-link" onClick={() => onGo("orders", o.id)} type="button"><code>{o.id}</code></button><small>{o.productName} · {o.gb} GB</small></td>
                    <td><WhoChip onOpen={onOpenCustomer} who={o.who} /></td>
                    <td><strong>{money(o.total)}</strong></td>
                    <td><StatusBadge now={now} order={o} /></td>
                    <td><OrderActions adminKey={adminKey} onChange={() => load()} order={o} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
