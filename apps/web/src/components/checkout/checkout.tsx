"use client";

import { useEffect, useMemo, useState } from "react";
import { api, saveOrder, type Order, type Package, type Product, type RegionItem, type RegionLevel } from "@/lib/api";
import { ArrowRightIcon, CheckIcon, InfoIcon, MapPinIcon } from "../icons";
import { useSession } from "@/lib/auth-client";
import { openAuth } from "../site-header";
import { ReviewModal } from "../reviews/customer-reviews";

export type CheckoutSelection = { packageId?: string; qty?: number; productId?: string; gb?: number };

// Same as the API: MAX_QUANTITY in apps/api/src/index.ts, NARROW_TARGETING_MULTIPLIER in orders.ts.
const MAX_QTY = 20;
const NARROW_MULTIPLIER = 2;
const LOW_IPS = 50;

// Used when live counts can't be loaded, so people can still pick a country.
const FALLBACK_COUNTRIES = ["us", "gb", "de", "fr", "nl", "ca", "au", "in", "bd", "br", "jp", "vn", "id", "ph", "tr", "it", "es", "pl", "mx", "pk"];

function money(n: number) {
  return `$${Number(n.toFixed(2)).toLocaleString("en-US")}`;
}
function ips(n: number) {
  return n.toLocaleString("en-US");
}
const regionNames = typeof Intl !== "undefined" && "DisplayNames" in Intl ? new Intl.DisplayNames(["en"], { type: "region" }) : null;
function countryName(code: string) {
  try {
    return regionNames?.of(code.toUpperCase()) ?? code.toUpperCase();
  } catch {
    return code.toUpperCase();
  }
}
function flag(code: string) {
  return /^[a-z]{2}$/i.test(code) ? String.fromCodePoint(...[...code.toUpperCase()].map((c) => 0x1f1a5 + c.charCodeAt(0))) : "🌐";
}

// Same rule as the API's customQuote: price of the biggest package not larger than the amount.
function tierFor(product: Product, gb: number) {
  const sorted = [...product.packages].sort((a, b) => a.gb - b.gb);
  return [...sorted].reverse().find((p) => p.gb <= gb) ?? sorted[0];
}

type Stats = { items: RegionItem[] | null; error: string; loading: boolean; checkedAt: string | null };
const emptyStats: Stats = { items: null, error: "", loading: false, checkedAt: null };

function useRegionStats(level: RegionLevel, country: string, enabled: boolean, refresh: number) {
  const [stats, setStats] = useState<Stats>(emptyStats);
  useEffect(() => {
    if (!enabled) return setStats(emptyStats);
    let live = true;
    setStats((s) => ({ ...s, loading: true, error: "" }));
    api.regions(level, level === "country" ? undefined : country)
      .then((d) => live && setStats({ items: d.items, error: "", loading: false, checkedAt: d.checkedAt }))
      .catch((e) => live && setStats({ items: null, error: e instanceof Error ? e.message : "Could not check availability.", loading: false, checkedAt: null }));
    return () => { live = false; };
  }, [level, country, enabled, refresh]);
  return stats;
}

function Availability({ count, loading, error, label }: { count: number | null; loading: boolean; error: string; label: string }) {
  if (loading) return <div className="co-avail is-loading" aria-live="polite"><span className="co-dot" /> Checking {label}…</div>;
  if (error) return <div className="co-avail is-unknown" aria-live="polite"><InfoIcon /> <div><b>Could not check {label} right now.</b><span>{error}</span></div></div>;
  if (count === null) return null;
  if (count === 0) return <div className="co-avail is-none" aria-live="polite"><span className="co-dot" /> <div><b>No proxies in {label} right now.</b><span>Try a nearby city, the whole country, or check again later.</span></div></div>;
  const low = count < LOW_IPS;
  return (
    <div className={`co-avail ${low ? "is-low" : "is-ok"}`} aria-live="polite">
      <span className="co-dot" />
      <div><b>{low ? "Limited" : "Available"} in {label}: {ips(count)} IPs right now</b>
        <span>{low ? "Few IPs here, so sticky sessions may rotate more often." : "Live count from the DataImpulse pool. It changes all the time."}</span></div>
    </div>
  );
}

function RegionList({ items, selected, onSelect, query, kind }: { items: RegionItem[]; selected: string; onSelect: (key: string) => void; query: string; kind: string }) {
  const q = query.trim().toLowerCase();
  const max = items[0]?.value ?? 1;
  const shown = (q ? items.filter((i) => i.label.toLowerCase().includes(q) || i.key.includes(q)) : items).slice(0, q ? 60 : 20);
  if (shown.length === 0) return <p className="co-empty">No {kind} matches “{query}” right now.</p>;
  return (
    <ul className="co-list" role="listbox" aria-label={`Choose a ${kind}`}>
      {shown.map((i) => (
        <li key={i.key}>
          <button aria-selected={selected === i.key} className={selected === i.key ? "is-on" : undefined} onClick={() => onSelect(i.key)} role="option" type="button">
            {kind === "country" && <span className="co-flag" aria-hidden="true">{flag(i.key)}</span>}
            <span className="co-list-name">{i.label}{i.value < LOW_IPS && <small className="co-low">Low</small>}</span>
            <span className="co-bar" aria-hidden="true"><span style={{ width: `${Math.max(4, (i.value / max) * 100)}%` }} /></span>
            <span className="co-count">{ips(i.value)}<small> IPs</small></span>
          </button>
        </li>
      ))}
      {!q && items.length > 20 && <li className="co-more">+{items.length - 20} more. Search by name to find them.</li>}
    </ul>
  );
}

export function Checkout({ selection }: { selection: CheckoutSelection }) {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [loadError, setLoadError] = useState("");
  useEffect(() => {
    api.products().then(setProducts).catch(() => setLoadError("Products could not be loaded. Please refresh in a moment."));
  }, []);

  const [qty, setQty] = useState(Math.min(MAX_QTY, Math.max(1, Math.floor(selection.qty ?? 1))));
  const [gbText, setGbText] = useState(String(selection.gb ?? 20));

  // Location
  const [country, setCountry] = useState(""); // "" = any country
  const [scope, setScope] = useState<"country" | "state" | "city">("country");
  const [area, setArea] = useState(""); // state or city key
  const [areaText, setAreaText] = useState(""); // typed name when live lists are unavailable
  const [countryQuery, setCountryQuery] = useState("");
  const [areaQuery, setAreaQuery] = useState("");
  const [refresh, setRefresh] = useState(0);

  const countries = useRegionStats("country", "", true, refresh);
  const areas = useRegionStats(scope === "state" ? "state" : "city", country, Boolean(country) && scope !== "country", refresh);

  // Billing details for the invoice
  const { data: session, isPending: sessionLoading } = useSession();
  const loggedIn = Boolean(session?.user);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  useEffect(() => {
    if (session?.user) {
      setName((n) => n || session.user.name || "");
      setEmail((e) => e || session.user.email || "");
    }
  }, [session?.user]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [placed, setPlaced] = useState<{ order: Order; where: string; token: string } | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewed, setReviewed] = useState(false);

  const found = useMemo(() => {
    if (!products) return null;
    if (selection.packageId) {
      for (const product of products) {
        const pkg = product.packages.find((p) => p.id === selection.packageId);
        if (pkg) return { product, pkg: pkg as Package | null };
      }
      return undefined;
    }
    const product = products.find((p) => p.id === selection.productId && p.customGb && p.packages.length > 0);
    return product ? { product, pkg: null } : undefined;
  }, [products, selection.packageId, selection.productId]);

  if (loadError) return <Shell><p className="co-status" role="alert">{loadError}</p></Shell>;
  if (!products || found === null) return <Shell><div className="co-skeleton" aria-busy="true" /></Shell>;
  if (!found) {
    return (
      <Shell>
        <div className="co-status"><h2>Pick a package first</h2><p>This checkout link doesn’t match a package we sell right now.</p>
          <a className="co-buy is-inline" href="/products">See packages <ArrowRightIcon /></a></div>
      </Shell>
    );
  }

  const { product, pkg } = found;
  const range = product.customGb;
  const customGb = Number(gbText);
  const customValid = !pkg && !!range && Number.isInteger(customGb) && customGb >= range.min && customGb <= range.max;
  const tier = pkg ?? (customValid ? tierFor(product, customGb) : null);
  const gb = pkg ? pkg.gb * qty : customValid ? customGb : 0;
  const bonusGb = pkg?.bonusGb ?? 0;
  const narrow = Boolean(country) && scope !== "country" && Boolean(area || areaText.trim());
  const multiplier = narrow ? NARROW_MULTIPLIER : 1;
  const basePrice = tier?.pricePerGb ?? 0;
  const total = Math.round(basePrice * multiplier * gb * 100) / 100;

  const countryItems = countries.items;
  const countryCount = country && countryItems ? countryItems.find((i) => i.key === country)?.value ?? 0 : null;
  const countryLabel = country ? countryItems?.find((i) => i.key === country)?.label ?? countryName(country) : "Any country";
  const areaItems = areas.items;
  const areaKey = area || areaText.trim().toLowerCase();
  const areaLabel = area ? areaItems?.find((i) => i.key === area)?.label ?? area : areaText.trim();
  const areaCount = area && areaItems ? areaItems.find((i) => i.key === area)?.value ?? 0 : null;
  const worldwideCount = countryItems ? countryItems.reduce((n, i) => n + i.value, 0) : null;
  const locationLabel = narrow ? `${areaLabel}, ${countryLabel}` : countryLabel;
  const liveDown = Boolean(countries.error);

  function pickCountry(code: string) {
    setCountry(code);
    setArea("");
    setAreaText("");
    setAreaQuery("");
    setError("");
  }

  async function placeOrder() {
    if (!tier || gb <= 0) return;
    // Anyone can build the order; paying needs an account.
    if (!loggedIn) {
      setError("");
      return openAuth("signin");
    }
    if (country && scope !== "country" && !areaKey) return setError(`Choose a ${scope}, or switch to the whole country.`);
    if (name.trim().length < 2) return setError("Enter your name for the invoice.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) return setError("Enter a valid email address.");
    setBusy(true);
    setError("");
    try {
      // Counts are a live snapshot: check the final choice again before ordering.
      if (country && !liveDown) {
        const level: RegionLevel = narrow ? (scope as RegionLevel) : "country";
        const fresh = await api.regions(level, narrow ? country : undefined).catch(() => null);
        const now = fresh ? (fresh.items.find((i) => i.key === (narrow ? areaKey : country))?.value ?? 0) : null;
        if (now === 0) {
          setRefresh((r) => r + 1);
          throw new Error(`${locationLabel} has no proxies right now. Pick another location or the whole country.`);
        }
      }
      const where = { ...(country ? { country } : {}), ...(narrow ? { [scope]: areaKey } : {}), name: name.trim(), email: email.trim() };
      const { order, accessToken } = await api.createOrder(pkg ? { packageId: pkg.id, quantity: qty, ...where } : { productId: product.id, gb, ...where });
      saveOrder({ id: order.id, accessToken });
      setPlaced({ order, where: locationLabel, token: accessToken });
      setReviewOpen(true); // ask for a rating right after the purchase
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not place the order.");
    } finally {
      setBusy(false);
    }
  }

  if (placed) {
    return (
      <Shell>
        <PlacedOrder initial={placed.order} onRate={() => setReviewOpen(true)} reviewed={reviewed} token={placed.token} where={placed.where} />
        {reviewOpen && (
          <ReviewModal afterPurchase onClose={() => setReviewOpen(false)} onPosted={() => setReviewed(true)}
            order={{ id: placed.order.id, token: placed.token, productName: placed.order.productName }} />
        )}
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="co-grid">
        <div className="co-main">
          {/* 1. Package */}
          <section className="co-card" aria-labelledby="co-step-1">
            <header className="co-card-head"><span className="co-step">1</span><h2 id="co-step-1">Your package</h2><a className="co-link" href="/products">Change</a></header>
            <div className="co-pkg">
              <div>
                <p className="co-pkg-name">{product.name} proxy</p>
                <p className="co-pkg-meta">{product.tagline}</p>
              </div>
              {pkg ? (
                <div className="co-stepper" role="group" aria-label="Quantity">
                  <button aria-label="Fewer" disabled={qty <= 1} onClick={() => setQty((q) => Math.max(1, q - 1))} type="button">−</button>
                  <span><b>{qty}</b> × {pkg.gb} GB</span>
                  <button aria-label="More" disabled={qty >= MAX_QTY} onClick={() => setQty((q) => Math.min(MAX_QTY, q + 1))} type="button">+</button>
                </div>
              ) : range && (
                <label className="co-stepper">
                  <span className="sr-only">Traffic in GB</span>
                  <button aria-label="Less" disabled={!customValid || customGb <= range.min} onClick={() => setGbText(String(Math.max(range.min, customGb - 1)))} type="button">−</button>
                  <input inputMode="numeric" onChange={(e) => setGbText(e.target.value.replace(/\D/g, ""))} value={gbText} />
                  <span>GB</span>
                  <button aria-label="More" disabled={!customValid || customGb >= range.max} onClick={() => setGbText(String(Math.min(range.max, customGb + 1)))} type="button">+</button>
                </label>
              )}
            </div>
            {!pkg && range && !customValid && <p className="co-error">Choose a whole number from {range.min} to {range.max} GB.</p>}
          </section>

          {/* 2. Location */}
          <section className="co-card" aria-labelledby="co-step-2">
            <header className="co-card-head"><span className="co-step">2</span><h2 id="co-step-2">Proxy location</h2>
              {!liveDown && <button className="co-link" disabled={countries.loading} onClick={() => setRefresh((r) => r + 1)} type="button">{countries.loading ? "Checking…" : "Refresh counts"}</button>}
            </header>
            <p className="co-hint">See how many IPs each region has right now, then choose where your proxy connects from.</p>

            <div className="co-choice-row">
              <button className={`co-choice${!country ? " is-on" : ""}`} onClick={() => pickCountry("")} type="button">
                <span className="co-flag" aria-hidden="true">🌐</span>
                <span><b>Any country</b><small>{worldwideCount !== null ? `${ips(worldwideCount)} IPs worldwide` : "Fastest, widest pool"}</small></span>
              </button>
              {country && (
                <button className="co-choice is-on" type="button">
                  <span className="co-flag" aria-hidden="true">{flag(country)}</span>
                  <span><b>{countryLabel}</b><small>{countryCount !== null ? `${ips(countryCount)} IPs right now` : "Selected"}</small></span>
                </button>
              )}
            </div>

            <div className="co-search">
              <MapPinIcon />
              <input aria-label="Search countries" onChange={(e) => setCountryQuery(e.target.value)} placeholder="Search a country, e.g. Bangladesh" value={countryQuery} />
            </div>
            {country && !countryQuery ? <p className="co-hint co-collapsed">Search above to pick a different country.</p>
              : countries.loading && !countryItems ? <div className="co-list-skeleton" aria-busy="true" />
              : countryItems ? <RegionList items={countryItems} kind="country" onSelect={(c) => { pickCountry(c); setCountryQuery(""); }} query={countryQuery} selected={country} />
              : (
                <>
                  <div className="co-avail is-unknown"><InfoIcon /> <div><b>Live IP counts are unavailable right now.</b><span>{countries.error} You can still pick a country.</span></div></div>
                  <ul className="co-list" role="listbox" aria-label="Choose a country">
                    {FALLBACK_COUNTRIES.filter((c) => countryName(c).toLowerCase().includes(countryQuery.trim().toLowerCase())).map((c) => (
                      <li key={c}><button aria-selected={country === c} className={country === c ? "is-on" : undefined} onClick={() => { pickCountry(c); setCountryQuery(""); }} role="option" type="button">
                        <span className="co-flag" aria-hidden="true">{flag(c)}</span><span className="co-list-name">{countryName(c)}</span>
                      </button></li>
                    ))}
                  </ul>
                </>
              )}

            {country && (
              <div className="co-narrow">
                <p className="co-sub">Target a smaller area in {countryLabel}?</p>
                <div className="co-seg" role="radiogroup" aria-label="Targeting level">
                  {(["country", "state", "city"] as const).map((s) => (
                    <button aria-checked={scope === s} className={scope === s ? "is-on" : undefined} key={s} onClick={() => { setScope(s); setArea(""); setAreaText(""); setAreaQuery(""); setError(""); }} role="radio" type="button">
                      {s === "country" ? "Whole country" : s === "state" ? "State / region" : "City"}{s !== "country" && <small>2× price</small>}
                    </button>
                  ))}
                </div>

                {scope === "country" ? (
                  <Availability count={countryCount} error={countries.error} label={countryLabel} loading={countries.loading} />
                ) : (
                  <>
                    <p className="co-note"><InfoIcon /> DataImpulse bills state and city targeting at double the normal rate, so the price per GB is 2×.</p>
                    {areas.loading && !areaItems ? <div className="co-list-skeleton" aria-busy="true" />
                      : areaItems ? (
                        <>
                          <div className="co-search">
                            <MapPinIcon />
                            <input aria-label={`Search ${scope === "state" ? "states" : "cities"}`} onChange={(e) => setAreaQuery(e.target.value)} placeholder={scope === "state" ? "Search a state or region" : "Search a city, e.g. Dhaka"} value={areaQuery} />
                          </div>
                          {areaItems.length === 0 ? <p className="co-empty">No {scope === "state" ? "state" : "city"} data for {countryLabel} right now. Use the whole country instead.</p>
                            : <RegionList items={areaItems} kind={scope} onSelect={(k) => { setArea(k); setError(""); }} query={areaQuery} selected={area} />}
                          {area && <Availability count={areaCount} error="" label={areaLabel} loading={false} />}
                        </>
                      ) : (
                        <>
                          <Availability count={null} error={areas.error} label={`${scope === "state" ? "states" : "cities"} in ${countryLabel}`} loading={false} />
                          <label className="co-field">{scope === "state" ? "State name" : "City name"}
                            <input onChange={(e) => setAreaText(e.target.value)} placeholder={scope === "state" ? "e.g. california" : "e.g. dhaka"} value={areaText} />
                          </label>
                        </>
                      )}
                  </>
                )}
              </div>
            )}
          </section>

          {/* 3. Details */}
          <section className="co-card" aria-labelledby="co-step-3">
            <header className="co-card-head"><span className="co-step">3</span><h2 id="co-step-3">Your details</h2></header>
            <p className="co-hint">Shown on your invoice.</p>
            <div className="co-fields">
              <label className="co-field">Full name<input autoComplete="name" maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Your name" value={name} /></label>
              <label className="co-field">Email<input autoComplete="email" maxLength={120} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" type="email" value={email} /></label>
            </div>
          </section>
        </div>

        {/* Summary */}
        <aside className="co-summary" aria-labelledby="co-summary-title">
          <h2 id="co-summary-title">Order summary</h2>
          <dl>
            <div><dt>Product</dt><dd>{product.name}</dd></div>
            <div><dt>Traffic</dt><dd>{gb ? `${gb} GB` : "—"}{bonusGb ? <small> + {bonusGb} GB bonus</small> : null}</dd></div>
            <div><dt>Location</dt><dd>{country ? <>{flag(country)} {locationLabel}</> : "🌐 Any country"}</dd></div>
            <div><dt>Price per GB</dt><dd>{tier ? money(basePrice * multiplier) : "—"}{narrow && <small> ({money(basePrice)} × 2)</small>}</dd></div>
            <div><dt>Valid for</dt><dd>{tier ? `${tier.validDays} days` : "—"}</dd></div>
          </dl>
          <div className="co-total"><span>Total</span><strong>{gb ? money(total) : "—"}</strong></div>
          {error && <p className="co-error" role="alert">{error}</p>}
          {!loggedIn && !sessionLoading && <p className="co-login-note">Your selection is kept. Log in or create an account to place the order and pay.</p>}
          <button className="co-buy" disabled={busy || !tier || gb <= 0 || sessionLoading} onClick={placeOrder} type="button">
            {busy ? "Checking availability…" : loggedIn ? <>Place order &amp; pay <ArrowRightIcon /></> : <>Log in to pay <ArrowRightIcon /></>}
          </button>
          <ul className="co-perks">
            <li><CheckIcon /> Your own proxy login, shown in the dashboard</li>
            <li><CheckIcon /> Reserved for 20 minutes while you pay</li>
            <li><CheckIcon /> PDF invoice + payment code once paid</li>
            <li><CheckIcon /> Location is built into your proxy login</li>
          </ul>
        </aside>
      </div>
    </Shell>
  );
}

// After ordering: reservation countdown, then (once the admin confirms payment) the code and invoice.
function PlacedOrder({ initial, token, where, reviewed, onRate }: { initial: Order; token: string; where: string; reviewed: boolean; onRate: () => void }) {
  const [order, setOrder] = useState(initial);
  const [now, setNow] = useState(() => Date.now());
  const [dlError, setDlError] = useState("");
  const waiting = order.status === "pending_payment";

  useEffect(() => {
    if (!waiting) return;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const poll = setInterval(() => api.order(order.id, token).then((d) => setOrder(d.order)).catch(() => {}), 10_000);
    return () => { clearInterval(tick); clearInterval(poll); };
  }, [waiting, order.id, token]);

  const left = order.reservedUntil ? Math.max(0, Date.parse(order.reservedUntil) - now) : 0;
  const mm = Math.floor(left / 60000);
  const ss = String(Math.floor((left % 60000) / 1000)).padStart(2, "0");
  const paid = Boolean(order.paidAt);

  return (
    <section className="co-done">
      <span className={`co-done-icon${paid ? "" : " is-wait"}`}>{paid ? <CheckIcon /> : "⏱"}</span>
      <h2>{paid ? "Payment received" : order.status === "cancelled" ? "Reservation released" : "Order reserved"}</h2>
      {paid ? <p>Thank you! Your invoice and payment code are ready. Your proxy login appears in the dashboard once it is activated.</p>
        : order.status === "cancelled" ? <p>This order wasn’t paid within 20 minutes, so we released it. If you already paid, contact support with order <b>{order.id}</b>.</p>
        : <p>Your order <b>{order.id}</b> is reserved. Pay within <b className="co-timer">{mm}:{ss}</b> or the reservation is released. This page updates by itself when your payment is confirmed.</p>}

      {paid && order.paymentCode && (
        <div className="co-code">
          <span>Your payment code</span>
          <strong>{order.paymentCode}</strong>
          <button className="co-link" onClick={() => navigator.clipboard.writeText(order.paymentCode!)} type="button">Copy</button>
        </div>
      )}

      <dl className="co-done-grid">
        <div><dt>Package</dt><dd>{order.productName} · {order.gb} GB{order.bonusGb ? ` + ${order.bonusGb} GB bonus` : ""}</dd></div>
        <div><dt>Location</dt><dd>{where}</dd></div>
        <div><dt>{paid ? "Invoice" : "Valid for"}</dt><dd>{paid ? order.invoiceNumber : `${order.validDays} days after activation`}</dd></div>
        <div><dt>{paid ? "Total paid" : "Total to pay"}</dt><dd className="co-done-total">{money(order.total)}</dd></div>
      </dl>
      <div className="co-done-actions">
        {paid && <button className="co-buy is-inline" onClick={() => api.invoice(order.id, token).catch((e) => setDlError(e.message))} type="button">Download invoice (PDF)</button>}
        <a className={paid ? "co-link" : "co-buy is-inline"} href="/dashboard-user">Go to dashboard <ArrowRightIcon /></a>
        {!paid && order.status !== "cancelled" && <a className="co-link" href="#contact">Contact support to pay</a>}
        {!reviewed && <button className="co-link" onClick={onRate} type="button">★ Rate your experience</button>}
      </div>
      {dlError && <p className="co-error">{dlError}</p>}
    </section>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <section className="co-page" aria-labelledby="co-title">
      <div className="co-head">
        <span className="co-eyebrow">Checkout</span>
        <h1 id="co-title">Choose where your <em>proxy</em> connects</h1>
        <p>Live IP counts for every country and city, straight from the DataImpulse pool.</p>
      </div>
      {children}
    </section>
  );
}
