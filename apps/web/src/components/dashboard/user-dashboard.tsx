"use client";

import { useEffect, useMemo, useState } from "react";
import { api, saveOrder, savedOrders, type Order, type Traffic } from "@/lib/api";
import { CheckIcon, CopyIcon, EyeIcon, EyeOffIcon, InfoIcon, ListIcon, ListSortIcon } from "../icons";

type Account = { login: string | null; password: string | null; host: string; port: number; trafficGb: number };
const DEFAULT_HOST = "gw.dataimpulse.com";
const DEFAULT_PORT = 823;

export type Loaded = { order: Order; traffic: Traffic | null; token: string };
const statusLabel: Record<Order["status"], string> = { pending_payment: "Reserved · awaiting payment", paid: "Paid · activating", active: "Active", failed: "Needs attention", expired: "Expired", cancelled: "Cancelled" };

// Fetch every order this browser placed; show the newest active one, else the newest.
export function useOrders() {
  const [orders, setOrders] = useState<Loaded[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    async function load() {
      // Orders from this browser, plus (when signed in) the account's orders from other devices.
      const mine = await api.myOrders().catch(() => []);
      for (const o of [...mine].reverse()) if (!savedOrders().some((s) => s.id === o.id)) saveOrder(o);
      const saved = savedOrders();
      const results = await Promise.allSettled(saved.map((o) => api.order(o.id, o.accessToken)));
      const ok = results.flatMap((r, i) => (r.status === "fulfilled" ? [{ ...r.value, token: saved[i].accessToken }] : []));
      if (!live) return;
      if (saved.length > 0 && ok.length === 0) setError("Could not load your orders. Please refresh in a moment.");
      setOrders(ok);
    }
    load();
    // Keep reserved/paid orders fresh so the code and invoice appear without a reload.
    const t = setInterval(() => { if (document.visibilityState === "visible") load(); }, 20_000);
    return () => { live = false; clearInterval(t); };
  }, []);

  return { orders, error };
}

const countries = [
  { code: "any", name: "Any country" },
  { code: "us", name: "United States" },
  { code: "gb", name: "United Kingdom" },
  { code: "ca", name: "Canada" },
  { code: "de", name: "Germany" },
  { code: "fr", name: "France" },
  { code: "nl", name: "Netherlands" },
  { code: "in", name: "India" },
  { code: "bd", name: "Bangladesh" },
  { code: "br", name: "Brazil" },
  { code: "au", name: "Australia" },
  { code: "jp", name: "Japan" },
];

type Config = { mode: "default" | "filters"; country: string; state: string; city: string; zip: string; rotation: string; anonymous: boolean; excludeAsn: string };
const emptyConfig: Config = { mode: "default", country: "us", state: "", city: "", zip: "", rotation: "30", anonymous: false, excludeAsn: "" };
const STORAGE_KEY = "dataimplus-proxy-config";

function CopyField({ label, value, secret }: { label: string; value: string | null; secret?: boolean }) {
  const [copied, setCopied] = useState(false);
  const [shown, setShown] = useState(false);
  const pending = value === null;
  const display = pending ? "credentials pending" : secret && !shown ? "•".repeat(12) : value;

  async function copy() {
    if (pending) return;
    await navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="ud-field">
      <span className="ud-field-label">{label}</span>
      <div className={`ud-copy${pending ? " is-pending" : ""}`}>
        <span className="ud-copy-value">{display}</span>
        {secret && !pending && (
          <button aria-label={shown ? `Hide ${label}` : `Show ${label}`} className="ud-copy-btn" onClick={() => setShown((s) => !s)} type="button">
            {shown ? <EyeOffIcon /> : <EyeIcon />}
          </button>
        )}
        <button aria-label={`Copy ${label}`} className="ud-copy-btn" disabled={pending} onClick={copy} title={copied ? "Copied" : "Copy"} type="button">
          {copied ? <CheckIcon className="is-copied" /> : <CopyIcon />}
        </button>
      </div>
    </div>
  );
}

function Hint({ text }: { text: string }) {
  return <span className="ud-hint" tabIndex={0}><InfoIcon /><span role="tooltip">{text}</span></span>;
}

export function UserDashboard() {
  const [unit, setUnit] = useState<"GB" | "MB">("GB");
  const [view, setView] = useState<"form" | "list">("form");
  const [saved, setSaved] = useState<Config>(emptyConfig);
  const [config, setConfig] = useState<Config>(emptyConfig);
  const [notice, setNotice] = useState("");
  const { orders, error: ordersError } = useOrders();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const current = orders?.find((o) => o.order.id === selectedId) ?? orders?.find((o) => o.order.status === "active") ?? orders?.[0] ?? null;
  const proxy = current?.order.proxy ?? null;
  const account: Account = {
    login: proxy?.login ?? null,
    password: proxy?.password ?? null,
    host: proxy?.host ?? DEFAULT_HOST,
    port: proxy?.port ?? DEFAULT_PORT,
    trafficGb: current?.traffic?.leftGb ?? 0,
  };
  const productName = current?.order.productName ?? "Residential";
  const statusText = !orders ? "Loading" : current ? statusLabel[current.order.status] : "Not created";

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = { ...emptyConfig, ...JSON.parse(stored) } as Config;
        setSaved(parsed);
        setConfig(parsed);
      }
    } catch { /* ignore bad stored data */ }
  }, []);

  const active = current?.order.status === "active" && account.login !== null;
  const dirty = useMemo(() => JSON.stringify(config) !== JSON.stringify(saved), [config, saved]);
  const traffic = unit === "GB" ? account.trafficGb : account.trafficGb * 1024;
  const trafficLabel = `${traffic.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${unit}`;

  function update<K extends keyof Config>(key: K, value: Config[K]) {
    setConfig((c) => ({ ...c, [key]: value }));
    setNotice("");
  }

  function save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    setSaved(config);
    setNotice("Configuration saved.");
  }

  function clear() {
    setConfig(emptyConfig);
    setNotice("");
  }

  const proxyLine = `${account.host}:${account.port}:${account.login ?? "LOGIN"}:${account.password ?? "PASSWORD"}`;

  return (
    <main className="ud-page">
      <div className="ud-top">
        <section aria-labelledby="ud-cred-title" className="ud-card">
          <div className="ud-order-row">
            <span className="ud-pill">{productName}</span>
            {orders && orders.length > 1 && (
              <select aria-label="Order" className="ud-order-select" onChange={(e) => setSelectedId(e.target.value)} value={current?.order.id}>
                {orders.map(({ order }) => <option key={order.id} value={order.id}>{order.productName} · {order.gb + order.bonusGb} GB · {statusLabel[order.status]}</option>)}
              </select>
            )}
          </div>
          <div className="ud-cred-head">
            <div>
              <p className="ud-eyebrow">Proxy access</p>
              <h1 className="ud-title" id="ud-cred-title">Gateway credentials</h1>
            </div>
            <span className={`ud-status ${active ? "is-active" : "is-pending"}`}>{statusText}</span>
          </div>
          <div className="ud-fields">
            <CopyField label="Login" value={account.login} />
            <CopyField label="Password" secret value={account.password} />
            <CopyField label="Proxy host" value={account.host} />
            <CopyField label="Proxy port" value={String(account.port)} />
          </div>
          {ordersError && <p className="ud-muted ud-error" role="alert">{ordersError}</p>}
          {!active && !ordersError && orders && (
            <p className="ud-muted">
              {!current ? "Buy traffic to create your proxy account."
                : current.order.status === "pending_payment" ? `Order ${current.order.id} is reserved and waiting for payment (see Your orders below).`
                : current.order.status === "paid" ? `Payment received for ${current.order.id}. Your proxy is being activated.`
                : current.order.status === "cancelled" ? `Order ${current.order.id} was cancelled. Buy a package to get a proxy.`
                : current.order.status === "expired" ? `Order ${current.order.id} expired. Buy a new package to keep using the proxy.`
                : current.order.status === "failed" ? `Order ${current.order.id} could not be activated yet. Please contact support.`
                : "Add traffic to keep your proxy working."}
            </p>
          )}
        </section>

        <section aria-labelledby="ud-usage-title" className="ud-usage">
          <div className="ud-usage-head">
            <div>
              <p className="ud-eyebrow ud-eyebrow-light">Usage</p>
              <h2 className="ud-usage-title" id="ud-usage-title">Traffic left</h2>
            </div>
            <div aria-label="Traffic unit" className="ud-toggle" role="group">
              {(["GB", "MB"] as const).map((u) => (
                <button aria-pressed={unit === u} className={unit === u ? "is-on" : undefined} key={u} onClick={() => setUnit(u)} type="button">{u}</button>
              ))}
            </div>
          </div>
          <p className="ud-traffic">{trafficLabel}</p>
          <p className="ud-usage-sub">available {productName.toLowerCase()} traffic{current?.traffic?.used ? ` · ${current.traffic.used} used` : ""}</p>
          <div className="ud-balance"><span>Balance unit</span><strong>{unit}</strong></div>
          {current?.order.expiresAt && (
            <div className="ud-balance"><span>Valid until</span><strong>{new Date(current.order.expiresAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</strong></div>
          )}
          <a className="ud-primary" href="/products">Add GBs</a>
        </section>
      </div>

      <section aria-labelledby="ud-config-title" className="ud-card ud-config">
        <div className="ud-config-head">
          <h2 className="ud-config-title" id="ud-config-title">Proxy Configuration</h2>
          <div className="ud-views" role="group" aria-label="View">
            <button aria-label="Settings view" aria-pressed={view === "form"} className={view === "form" ? "is-on" : undefined} onClick={() => setView("form")} type="button"><ListIcon /></button>
            <button aria-label="Proxy list view" aria-pressed={view === "list"} className={view === "list" ? "is-on" : undefined} onClick={() => setView("list")} type="button"><ListSortIcon /></button>
          </div>
        </div>

        {view === "list" ? (
          <div className="ud-list">
            <p className="ud-muted">Use this line in your tool as <code>host:port:login:password</code>.</p>
            <CopyField label="Proxy" value={active ? proxyLine : null} />
          </div>
        ) : (
          <>
            <div className="ud-radios" role="radiogroup" aria-label="Targeting">
              <label className={config.mode === "default" ? "is-on" : undefined}>
                <input checked={config.mode === "default"} name="mode" onChange={() => update("mode", "default")} type="radio" /> Default Targeting
              </label>
              <label className={config.mode === "filters" ? "is-on" : undefined}>
                <input checked={config.mode === "filters"} name="mode" onChange={() => update("mode", "filters")} type="radio" /> Target Filters
              </label>
            </div>

            <label className="ud-label" htmlFor="ud-country">Country</label>
            <select className="ud-input" id="ud-country" onChange={(e) => update("country", e.target.value)} value={config.country}>
              {countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
            </select>

            {config.mode === "filters" && (
              <div className="ud-grid">
                <div><label className="ud-label" htmlFor="ud-state">State / Region</label><input className="ud-input" id="ud-state" onChange={(e) => update("state", e.target.value)} placeholder="e.g. California" value={config.state} /></div>
                <div><label className="ud-label" htmlFor="ud-city">City</label><input className="ud-input" id="ud-city" onChange={(e) => update("city", e.target.value)} placeholder="e.g. Los Angeles" value={config.city} /></div>
                <div><label className="ud-label" htmlFor="ud-zip">ZIP code</label><input className="ud-input" id="ud-zip" inputMode="numeric" onChange={(e) => update("zip", e.target.value)} placeholder="e.g. 90001" value={config.zip} /></div>
              </div>
            )}

            <div className="ud-grid">
              <div>
                <label className="ud-label" htmlFor="ud-rotation">Rotation interval <Hint text="Minutes to keep the same IP before rotating (sticky session length)." /></label>
                <input className="ud-input" id="ud-rotation" inputMode="numeric" max={120} min={1} onChange={(e) => update("rotation", e.target.value.replace(/\D/g, ""))} placeholder="30" value={config.rotation} />
              </div>
              <div>
                <span className="ud-label">Anonymous filter <Hint text="Only use IPs that are not flagged as proxies or VPNs." /></span>
                <label className="ud-check"><input checked={config.anonymous} onChange={(e) => update("anonymous", e.target.checked)} type="checkbox" /> Enable</label>
              </div>
              <div>
                <label className="ud-label" htmlFor="ud-asn">Exclude ASN <Hint text="Comma-separated AS numbers to skip, e.g. 7922, 701." /></label>
                <input className="ud-input" id="ud-asn" onChange={(e) => update("excludeAsn", e.target.value)} placeholder="AS Numbers" value={config.excludeAsn} />
              </div>
            </div>

            <div className="ud-actions">
              {notice && <span aria-live="polite" className="ud-notice"><CheckIcon /> {notice}</span>}
              <button className="ud-ghost" onClick={clear} type="button">Clear configuration</button>
              <button className="ud-save" disabled={!dirty} onClick={save} type="button">Save configuration</button>
            </div>
          </>
        )}
      </section>

      <OrderHistory orders={orders} />
    </main>
  );
}

function money(n: number) {
  return `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

export function OrderHistory({ orders }: { orders: Loaded[] | null }) {
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const anyReserved = orders?.some((o) => o.order.status === "pending_payment");
  useEffect(() => {
    if (!anyReserved) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [anyReserved]);

  if (!orders || orders.length === 0) return null;

  async function invoice(o: Loaded) {
    setBusy(o.order.id);
    setError("");
    try { await api.invoice(o.order.id, o.token); } catch (e) { setError(e instanceof Error ? e.message : "Could not download the invoice."); } finally { setBusy(null); }
  }

  return (
    <section aria-labelledby="ud-orders-title" className="ud-card ud-orders">
      <p className="ud-eyebrow">Purchases</p>
      <h2 className="ud-title" id="ud-orders-title">Your orders</h2>
      {error && <p className="ud-muted ud-error" role="alert">{error}</p>}
      <ul className="ud-order-list">
        {orders.map((o) => {
          const { order } = o;
          const left = order.reservedUntil ? Math.max(0, Date.parse(order.reservedUntil) - now) : 0;
          return (
            <li key={order.id}>
              <div className="ud-order-main">
                <strong>{order.productName} · {order.gb}{order.bonusGb ? ` + ${order.bonusGb}` : ""} GB</strong>
                <small>{order.id}{order.invoiceNumber ? ` · ${order.invoiceNumber}` : ""} · {new Date(order.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</small>
              </div>
              <span className={`ud-order-status is-${order.status}`}>{statusLabel[order.status]}</span>
              {order.status === "pending_payment" && <span className="ud-timer">⏱ {Math.floor(left / 60000)}:{String(Math.floor((left % 60000) / 1000)).padStart(2, "0")} to pay</span>}
              {order.paymentCode && (
                <button className="ud-code" onClick={() => { navigator.clipboard.writeText(order.paymentCode!); setCopied(order.id); setTimeout(() => setCopied(null), 1500); }} title="Copy payment code" type="button">
                  {copied === order.id ? "Copied!" : order.paymentCode}
                </button>
              )}
              <strong className="ud-order-total">{money(order.total)}</strong>
              {order.invoiceNumber ? (
                <button className="ud-invoice" disabled={busy === order.id} onClick={() => invoice(o)} type="button">{busy === order.id ? "Preparing…" : "Invoice PDF"}</button>
              ) : <span className="ud-invoice is-off">{order.status === "cancelled" ? "—" : "Invoice after payment"}</span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
