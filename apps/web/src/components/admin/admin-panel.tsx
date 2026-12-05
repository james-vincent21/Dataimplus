"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { adminApi, type ActivityType, type AdminMe, type Package, type PoolType, type Product } from "@/lib/api";
import { signIn, signOut, useSession } from "@/lib/auth-client";
import { Avatar } from "../avatar";
import { AdminsTab } from "./admin-admins";
import { ActivityTab } from "./admin-activity";
import { BlogTab } from "./admin-blog";
import { CustomersTab } from "./admin-customers";
import { DashboardTab } from "./admin-dashboard";
import { LiveToast, NotificationBell, useAdminLive } from "./admin-live";
import { OrdersTab } from "./admin-orders";
import { ReviewsTab } from "./admin-reviews";

const KEY_STORAGE = "dataimplus-admin-key";
// Stands in for the admin key when access comes from a Google sign-in (the cookie does the work).
const SESSION = "session";
const POOL_TYPES: { value: PoolType; label: string }[] = [
  { value: "residential", label: "Residential" },
  { value: "residential_premium", label: "Premium Residential" },
  { value: "mobile", label: "Mobile" },
  { value: "datacenter", label: "Datacenter" },
];

function money(n: number) {
  return `$${Number(n.toFixed(2))}`;
}

function message(e: unknown) {
  return e instanceof Error ? e.message : "Something went wrong.";
}

// ---------- Login ----------

function Login({ onLogin, deniedEmail }: { onLogin: (key: string) => void; deniedEmail: string | null }) {
  const [key, setKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [google, setGoogle] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await adminApi.products(key.trim());
      sessionStorage.setItem(KEY_STORAGE, key.trim());
      onLogin(key.trim());
    } catch (err) {
      setError(message(err) === "Unauthorized." ? "That admin key is not correct." : message(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="ad-login">
      <form className="ad-card ad-login-card" onSubmit={submit}>
        <p className="ad-eyebrow">Dataimplus</p>
        <h1>Admin panel</h1>
        <button className="ad-btn ad-google" disabled={google} onClick={async () => {
          setGoogle(true);
          setError("");
          const res = await signIn.social({ provider: "google", callbackURL: "/admin" }).catch((e: unknown) => ({ error: { message: message(e) } }));
          if (res?.error) { setError(res.error.message || "Google sign-in is not available."); setGoogle(false); }
        }} type="button">
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3Z" fill="#4285F4" /><path d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22Z" fill="#34A853" /><path d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1a10 10 0 0 0 0 9.2L6.4 14Z" fill="#FBBC05" /><path d="M12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.4L6.4 10C7.2 7.7 9.4 6 12 6Z" fill="#EA4335" /></svg>
          {google ? "Opening Google…" : "Continue with Google"}
        </button>
        {deniedEmail && (
          <p className="ad-error" role="alert">
            {deniedEmail} is not an admin. <button className="ad-link" onClick={() => signOut().then(() => location.reload())} type="button">Use another account</button>
          </p>
        )}
        {showKey ? (
          <>
            <label className="ad-label" htmlFor="ad-key">Admin key</label>
            <input autoComplete="current-password" autoFocus className="ad-input" id="ad-key" onChange={(e) => setKey(e.target.value)} placeholder="ADMIN_API_KEY from apps/api/.env" type="password" value={key} />
            <button className="ad-btn ad-btn-primary" disabled={!key.trim() || busy} type="submit">{busy ? "Checking…" : "Sign in with key"}</button>
          </>
        ) : (
          <button className="ad-link ad-key-toggle" onClick={() => setShowKey(true)} type="button">Use the admin key instead</button>
        )}
        {error && <p className="ad-error" role="alert">{error}</p>}
      </form>
    </main>
  );
}

// ---------- Products ----------

function newPackage(product: Product, all: Product[]): Package {
  const ids = new Set(all.flatMap((p) => p.packages.map((k) => k.id)));
  const prefix = product.id.slice(0, 24) || "pkg";
  let n = 1;
  while (ids.has(`${prefix}-${n}`)) n++;
  const last = product.packages[product.packages.length - 1];
  return { id: `${prefix}-${n}`, gb: 10, pricePerGb: last?.pricePerGb ?? 1, validDays: last?.validDays ?? 90 };
}

function newProduct(all: Product[]): Product {
  const ids = new Set(all.map((p) => p.id));
  let n = 1;
  while (ids.has(`product-${n}`)) n++;
  return { id: `product-${n}`, poolType: "residential", name: "New product", tagline: "", features: [], packages: [] };
}

function NumberField({ label, value, onChange, step = "1", optional }: { label: string; value: number | undefined; onChange: (v: number | undefined) => void; step?: string; optional?: boolean }) {
  return (
    <label className="ad-field">
      <span>{label}{optional && <em> optional</em>}</span>
      <input className="ad-input" inputMode="decimal" min="0" onChange={(e) => onChange(e.target.value === "" ? (optional ? undefined : Number.NaN) : Number(e.target.value))} step={step} type="number" value={value === undefined || Number.isNaN(value) ? "" : value} />
    </label>
  );
}

function PackageEditor({ pkg, index, count, onChange, onRemove, onMove }: { pkg: Package; index: number; count: number; onChange: (p: Package) => void; onRemove: () => void; onMove: (dir: -1 | 1) => void }) {
  const set = <K extends keyof Package>(k: K, v: Package[K]) => onChange({ ...pkg, [k]: v });
  const autoSave = pkg.originalPricePerGb && pkg.originalPricePerGb > pkg.pricePerGb ? Math.round((1 - pkg.pricePerGb / pkg.originalPricePerGb) * 100) : 0;
  const save = pkg.savePercent || autoSave;

  return (
    <div className="ad-pkg">
      <div className="ad-pkg-head">
        <strong>{Number.isFinite(pkg.gb) ? pkg.gb : "?"} GB</strong>
        <span className="ad-muted">
          {Number.isFinite(pkg.gb * pkg.pricePerGb) ? `Total ${money(pkg.gb * pkg.pricePerGb)}` : ""}{save > 0 ? ` · saves ${save}%` : ""}
        </span>
        <div className="ad-row ad-push">
          <button aria-label="Move up" className="ad-icon-btn" disabled={index === 0} onClick={() => onMove(-1)} type="button">↑</button>
          <button aria-label="Move down" className="ad-icon-btn" disabled={index === count - 1} onClick={() => onMove(1)} type="button">↓</button>
          <button className="ad-btn ad-btn-danger" onClick={onRemove} type="button">Remove</button>
        </div>
      </div>
      <div className="ad-grid">
        <label className="ad-field">
          <span>Package ID</span>
          <input className="ad-input" onChange={(e) => set("id", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} value={pkg.id} />
        </label>
        <NumberField label="GB" onChange={(v) => set("gb", v as number)} value={pkg.gb} />
        <NumberField label="Price per GB ($)" onChange={(v) => set("pricePerGb", v as number)} step="0.01" value={pkg.pricePerGb} />
        <NumberField label="Old price per GB ($)" onChange={(v) => set("originalPricePerGb", v)} optional step="0.01" value={pkg.originalPricePerGb} />
        <NumberField label="Bonus GB" onChange={(v) => set("bonusGb", v)} optional value={pkg.bonusGb} />
        <NumberField label="Valid days" onChange={(v) => set("validDays", v as number)} value={pkg.validDays} />
        <NumberField label="Stock left (empty = unlimited)" onChange={(v) => set("stock", v)} optional value={pkg.stock} />
        <NumberField label={`SAVE %${autoSave ? ` (auto: ${autoSave}%)` : ""}`} onChange={(v) => set("savePercent", v)} optional value={pkg.savePercent} />
        <label className="ad-field">
          <span>Banner text <em>optional</em></span>
          <input className="ad-input" maxLength={40} onChange={(e) => set("ribbon", e.target.value ? { text: e.target.value, tag: pkg.ribbon?.tag } : undefined)} placeholder="e.g. Limited-Time Offer" value={pkg.ribbon?.text ?? ""} />
        </label>
        <label className="ad-field">
          <span>Banner tag <em>optional</em></span>
          <input className="ad-input" disabled={!pkg.ribbon} maxLength={20} onChange={(e) => pkg.ribbon && set("ribbon", { text: pkg.ribbon.text, tag: e.target.value || undefined })} placeholder="e.g. Black Friday" value={pkg.ribbon?.tag ?? ""} />
        </label>
      </div>
      <div className="ad-checks">
        <label><input checked={!!pkg.featured} onChange={(e) => set("featured", e.target.checked)} type="checkbox" /> Show on home page</label>
        <label><input checked={!!pkg.highlight} onChange={(e) => set("highlight", e.target.checked)} type="checkbox" /> Highlight card</label>
        <label><input checked={!!pkg.showSave} onChange={(e) => set("showSave", e.target.checked)} type="checkbox" /> Show “SAVE %” pill</label>
      </div>
    </div>
  );
}

function ProductsTab({ adminKey }: { adminKey: string }) {
  const [saved, setSaved] = useState<Product[] | null>(null);
  const [draft, setDraft] = useState<Product[] | null>(null);
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    adminApi.products(adminKey).then((p) => { setSaved(p); setDraft(structuredClone(p)); }).catch((e) => setError(message(e)));
  }, [adminKey]);

  const dirty = useMemo(() => JSON.stringify(saved) !== JSON.stringify(draft), [saved, draft]);
  const i = draft ? Math.min(index, Math.max(draft.length - 1, 0)) : 0;
  const current = draft?.[i];

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function updateProduct(next: Product) {
    setDraft((d) => d!.map((p, j) => (j === i ? next : p)));
    setNotice("");
  }

  function addProduct() {
    setDraft((d) => [...d!, newProduct(d!)]);
    setIndex(draft!.length);
    setNotice("");
  }

  function moveProduct(dir: -1 | 1) {
    setDraft((d) => {
      const list = [...d!];
      [list[i], list[i + dir]] = [list[i + dir], list[i]];
      return list;
    });
    setIndex(i + dir);
  }

  function removeProduct(p: Product) {
    if (!window.confirm(`Remove ${p.name} and all its packages from the site? Existing orders are not affected.`)) return;
    setDraft((d) => d!.filter((_, j) => j !== i));
    setIndex(0);
  }

  async function save() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await adminApi.saveProducts(adminKey, draft!);
      setSaved(result);
      setDraft(structuredClone(result));
      setNotice("Saved. The website shows the new products now.");
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }

  if (!draft) return <section className="ad-card">{error ? <p className="ad-error">{error}</p> : <p className="ad-muted">Loading…</p>}</section>;

  return (
    <section className="ad-card">
      <div className="ad-section-head">
        <div>
          <h2>Products and packages</h2>
          <p className="ad-muted">Changes go live when you press Save. A product with no packages shows “Coming soon”.</p>
        </div>
        <div className="ad-row">
          <button className="ad-btn" disabled={!dirty || busy} onClick={() => { setDraft(structuredClone(saved!)); setError(""); }} type="button">Discard changes</button>
          <button className="ad-btn ad-btn-primary" disabled={!dirty || busy} onClick={save} type="button">{busy ? "Saving…" : "Save"}</button>
        </div>
      </div>
      {error && <p className="ad-error" role="alert">{error}</p>}
      {notice && <p className="ad-notice" aria-live="polite">{notice}</p>}

      <div className="ad-tabs" role="tablist" aria-label="Product">
        {draft.map((p, j) => (
          <button aria-selected={j === i} className={j === i ? "is-on" : undefined} key={j} onClick={() => setIndex(j)} role="tab" type="button">
            {p.name || p.id} <small>{p.packages.length}</small>
          </button>
        ))}
        <button className="ad-tab-add" onClick={addProduct} type="button">+ Add product</button>
      </div>

      {!current ? <p className="ad-empty">No products. Press “+ Add product” to create one.</p> : (
        <div className="ad-product" role="tabpanel">
          <div className="ad-grid">
            <label className="ad-field"><span>Name</span><input className="ad-input" maxLength={60} onChange={(e) => updateProduct({ ...current, name: e.target.value })} value={current.name} /></label>
            <label className="ad-field">
              <span>Product ID</span>
              <input className="ad-input" maxLength={40} onChange={(e) => updateProduct({ ...current, id: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })} value={current.id} />
            </label>
            <label className="ad-field">
              <span>DataImpulse pool type</span>
              <select className="ad-input" onChange={(e) => updateProduct({ ...current, poolType: e.target.value as PoolType })} value={current.poolType}>
                {POOL_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </label>
            <div className="ad-field">
              <span>Order on site</span>
              <div className="ad-row">
                <button aria-label="Move product left" className="ad-icon-btn" disabled={i === 0} onClick={() => moveProduct(-1)} type="button">←</button>
                <button aria-label="Move product right" className="ad-icon-btn" disabled={i === draft.length - 1} onClick={() => moveProduct(1)} type="button">→</button>
              </div>
            </div>
            <label className="ad-field ad-span-2"><span>Tagline</span><input className="ad-input" maxLength={200} onChange={(e) => updateProduct({ ...current, tagline: e.target.value })} value={current.tagline} /></label>
            <label className="ad-field ad-span-2">
              <span>Features <em>one per line</em></span>
              <textarea className="ad-input" onChange={(e) => updateProduct({ ...current, features: e.target.value.split("\n") })} rows={3} value={current.features.join("\n")} />
            </label>
          </div>

          <div className="ad-custom">
            <label className="ad-check"><input checked={!!current.customGb} onChange={(e) => updateProduct({ ...current, customGb: e.target.checked ? { min: 1, max: 1000 } : undefined })} type="checkbox" /> Let customers type their own GB amount</label>
            {current.customGb && (
              <div className="ad-row">
                <NumberField label="Min GB" onChange={(v) => updateProduct({ ...current, customGb: { ...current.customGb!, min: v as number } })} value={current.customGb.min} />
                <NumberField label="Max GB" onChange={(v) => updateProduct({ ...current, customGb: { ...current.customGb!, max: v as number } })} value={current.customGb.max} />
              </div>
            )}
          </div>

          <h3 className="ad-sub">Packages</h3>
          {current.packages.length === 0 && <p className="ad-empty">No packages yet. This product shows “Coming soon” on the site.</p>}
          {current.packages.map((pkg, k) => (
            <PackageEditor
              count={current.packages.length}
              index={k}
              key={k}
              onChange={(next) => updateProduct({ ...current, packages: current.packages.map((p, j) => (j === k ? next : p)) })}
              onMove={(dir) => {
                const list = [...current.packages];
                [list[k], list[k + dir]] = [list[k + dir], list[k]];
                updateProduct({ ...current, packages: list });
              }}
              onRemove={() => updateProduct({ ...current, packages: current.packages.filter((_, j) => j !== k) })}
              pkg={pkg}
            />
          ))}
          <div className="ad-row ad-product-foot">
            <button className="ad-btn" onClick={() => updateProduct({ ...current, packages: [...current.packages, newPackage(current, draft)] })} type="button">+ Add package</button>
            <button className="ad-btn ad-btn-danger ad-push" onClick={() => removeProduct(current)} type="button">Remove {current.name || "product"}</button>
          </div>
        </div>
      )}
    </section>
  );
}

// ---------- Shell ----------

type Tab = "dashboard" | "orders" | "customers" | "products" | "activity" | "blog" | "reviews" | "admins";
const TABS: { id: Tab; label: string }[] = [
  { id: "dashboard", label: "Dashboard" }, { id: "orders", label: "Orders" }, { id: "customers", label: "Customers" },
  { id: "products", label: "Products" }, { id: "activity", label: "History" }, { id: "blog", label: "Blog" }, { id: "reviews", label: "Reviews" }, { id: "admins", label: "Admins" },
];

function AdminShell({ adminKey, me, onLogout }: { adminKey: string; me: AdminMe | null; onLogout: () => void }) {
  const [tab, setTab] = useState<Tab>("dashboard");
  const [balance, setBalance] = useState<string>("…");
  const [focusOrder, setFocusOrder] = useState<string | null>(null);
  const [focusEmail, setFocusEmail] = useState<string | null>(null);
  const live = useAdminLive(adminKey);

  useEffect(() => {
    adminApi.balance(adminKey).then((b) => setBalance(String(b.balance))).catch(() => setBalance("not connected"));
  }, [adminKey]);

  function openCustomer(email: string) {
    setFocusEmail(email);
    setTab("customers");
  }

  function openRef(ref: string | null, type: ActivityType) {
    if (ref?.startsWith("ord_")) { setFocusOrder(ref); setTab("orders"); }
    else if (type === "review.created") setTab("reviews");
    else if (type === "customer.signup") setTab("customers");
    else if (type.startsWith("product") || type.startsWith("package")) setTab("activity");
  }

  return (
    <main className="ad-page">
      <header className="ad-top">
        <div>
          <p className="ad-eyebrow">Dataimplus</p>
          <h1>Admin panel</h1>
        </div>
        <div className="ad-row">
          <NotificationBell live={live} onOpenRef={openRef} onTest={() => void adminApi.notifyTest(adminKey).catch(() => {})} />
          <span className="ad-balance" title="Your DataImpulse reseller balance">DataImpulse balance: <strong>{balance}</strong></span>
          <a className="ad-btn" href="/products" target="_blank">View site</a>
          {me && (
            <span className="ad-me" title={me.email ?? "Signed in with the admin key"}>
              <Avatar className="ad-avatar ad-avatar-xs" image={me.image} name={me.name} />
              <span>{me.name}<small>{me.role === "super" ? "Super admin" : "Admin"}</small></span>
            </span>
          )}
          <button className="ad-btn" onClick={onLogout} type="button">Sign out</button>
        </div>
      </header>
      <nav aria-label="Admin sections" className="ad-tabs ad-main-tabs">
        {TABS.map((t) => (
          <button aria-current={tab === t.id ? "page" : undefined} className={tab === t.id ? "is-on" : undefined} key={t.id} onClick={() => { setTab(t.id); if (t.id !== "orders") setFocusOrder(null); }} type="button">{t.label}</button>
        ))}
      </nav>
      {tab === "dashboard" ? <DashboardTab adminKey={adminKey} onGo={(t, ref) => { setFocusOrder(ref ?? null); setTab(t); }} onOpenCustomer={openCustomer} refreshKey={live.tick} />
        : tab === "orders" ? <OrdersTab adminKey={adminKey} focusId={focusOrder} onOpenCustomer={openCustomer} refreshKey={live.tick} />
        : tab === "customers" ? <CustomersTab adminKey={adminKey} focusEmail={focusEmail} onFocusDone={() => setFocusEmail(null)} refreshKey={live.tick} />
        : tab === "products" ? <ProductsTab adminKey={adminKey} />
        : tab === "activity" ? <ActivityTab adminKey={adminKey} onOpenCustomer={openCustomer} onOpenOrder={(id) => { setFocusOrder(id); setTab("orders"); }} refreshKey={live.tick} />
        : tab === "blog" ? <BlogTab adminKey={adminKey} />
        : tab === "admins" ? <AdminsTab adminKey={adminKey} me={me} />
        : <ReviewsTab adminKey={adminKey} />}
      <LiveToast live={live} onOpenRef={openRef} />
    </main>
  );
}

export function AdminPanel() {
  const { data: session, isPending } = useSession();
  const [adminKey, setAdminKey] = useState<string | null>(null);
  const [me, setMe] = useState<AdminMe | null>(null);
  const [ready, setReady] = useState(false);
  const [denied, setDenied] = useState<string | null>(null);

  // Admin key from this tab, or else the Google sign-in (if that account is an admin).
  useEffect(() => {
    if (isPending) return;
    const stored = sessionStorage.getItem(KEY_STORAGE);
    const key = stored || (session?.user ? SESSION : null);
    if (!key) { setReady(true); return; }
    adminApi.me(key)
      .then((m) => { setMe(m); setAdminKey(key); setDenied(null); })
      .catch(() => {
        if (stored) sessionStorage.removeItem(KEY_STORAGE);
        else setDenied(session?.user.email ?? null);
      })
      .finally(() => setReady(true));
  }, [isPending, session?.user]);

  async function logout() {
    sessionStorage.removeItem(KEY_STORAGE);
    if (adminKey === SESSION) await signOut();
    setAdminKey(null);
    setMe(null);
  }

  if (!ready) return <main className="ad-login"><p className="ad-muted">Checking access…</p></main>;
  if (!adminKey) return <Login deniedEmail={denied} onLogin={(k) => { adminApi.me(k).then(setMe).catch(() => {}); setAdminKey(k); }} />;
  return <AdminShell adminKey={adminKey} me={me} onLogout={logout} />;
}
