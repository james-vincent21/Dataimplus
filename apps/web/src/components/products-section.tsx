"use client";

import { useEffect, useState } from "react";
import { api, type Package, type Product } from "@/lib/api";
import { ArrowRightIcon } from "./icons";

function money(value: number) {
  return `$${Number(value.toFixed(2))}`;
}

function useProducts() {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api.products().then(setProducts).catch(() => setError("Products could not be loaded. Please try again shortly."));
  }, []);
  return { products, error };
}

// The admin can set SAVE % by hand; otherwise it is worked out from the old price.
export function savePercent(pkg: Package) {
  if (pkg.savePercent) return pkg.savePercent;
  return pkg.originalPricePerGb && pkg.originalPricePerGb > pkg.pricePerGb ? Math.round((1 - pkg.pricePerGb / pkg.originalPricePerGb) * 100) : 0;
}

// Same limit as MAX_QUANTITY in apps/api/src/index.ts.
const MAX_QTY = 20;

function PackageCard({ pkg, label, selected, onSelect }: { pkg: Package; label?: string; selected: boolean; onSelect: () => void }) {
  const [qty, setQty] = useState(1);
  const total = pkg.pricePerGb * pkg.gb * qty;
  const save = savePercent(pkg);
  const qtyId = `qty-${pkg.id}`;
  const soldOut = pkg.stock !== undefined && pkg.stock <= 0;
  const maxQty = Math.min(MAX_QTY, pkg.stock ?? MAX_QTY);

  return (
    <article
      aria-label={`${pkg.gb} GB package${selected ? ", selected" : ""}`}
      className={`pkg${pkg.highlight ? " is-highlight" : ""}${pkg.ribbon ? " has-ribbon" : ""}${selected ? " is-selected" : ""}`}
      onClick={onSelect}
      onFocusCapture={onSelect}
    >
      {pkg.ribbon && (
        <div className="pkg-ribbon">
          {pkg.ribbon.tag && <span className="pkg-ribbon-tag">{pkg.ribbon.tag}</span>}
          <span>{pkg.ribbon.text}</span>
        </div>
      )}
      {label && <p className="pkg-label">{label}</p>}
      {selected && <span className="pkg-selected-mark" aria-hidden="true"><CheckBadge /></span>}
      <h3 className="pkg-gb">{pkg.gb} GB</h3>
      <p className="pkg-was">
        {pkg.originalPricePerGb ? <s>{money(pkg.originalPricePerGb)}/GB</s> : <span aria-hidden="true">&nbsp;</span>}
        {pkg.showSave && save > 0 && <span className={`pkg-save${pkg.highlight ? " is-strong" : ""}`}><CheckBadge /> SAVE {save}%</span>}
      </p>
      <p className="pkg-price"><strong>{money(pkg.pricePerGb)}</strong><span>/GB</span></p>
      <p className="pkg-total">Total: {money(total)}{qty > 1 && <small> ({pkg.gb * qty} GB)</small>}</p>

      {/* Always rendered (hidden when not selected) so every card keeps the same height and the buttons stay aligned. */}
      <div className={`pkg-qty${selected ? " is-on" : ""}`} aria-hidden={!selected}>
        <label htmlFor={qtyId}>Quantity</label>
        <div className="pkg-qty-stepper">
          <button aria-label="Fewer" disabled={qty <= 1} onClick={() => setQty((q) => Math.max(1, q - 1))} tabIndex={selected ? 0 : -1} type="button">−</button>
          <input id={qtyId} inputMode="numeric" onChange={(e) => { const n = Number(e.target.value.replace(/\D/g, "")); setQty(Math.min(maxQty, Math.max(1, n || 1))); }} tabIndex={selected ? 0 : -1} value={qty} />
          <button aria-label="More" disabled={qty >= maxQty} onClick={() => setQty((q) => Math.min(maxQty, q + 1))} tabIndex={selected ? 0 : -1} type="button">+</button>
        </div>
      </div>

      <div className="pkg-action">
        {pkg.bonusGb ? <span className="pkg-bonus">Bonus:{pkg.bonusGb}GB</span> : null}
        {soldOut
          ? <button className="pkg-buy" disabled type="button">Sold out</button>
          : <a className="pkg-buy" href={`/checkout?package=${encodeURIComponent(pkg.id)}${qty > 1 ? `&qty=${qty}` : ""}`}>Buy Now <ArrowRightIcon /></a>}
        {pkg.stock !== undefined && !soldOut && pkg.stock <= 10 && <span className="pkg-stock">Only {pkg.stock} left</span>}
      </div>

      <p className="pkg-valid">Valid for <span>{pkg.validDays} Days</span></p>
    </article>
  );
}

function CheckBadge() {
  return <svg aria-hidden="true" className="pkg-check" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="currentColor" /><path d="m7.5 12.3 3 3 6-6.3" fill="none" stroke="#fff" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.6" /></svg>;
}

function PackageGrid({ items }: { items: { pkg: Package; label?: string }[] }) {
  // The highlighted package starts selected so the quantity control is visible straight away.
  const [selectedId, setSelectedId] = useState(() => (items.find((i) => i.pkg.highlight) ?? items[0])?.pkg.id ?? null);
  return (
    <div className="pkg-grid">
      {items.map(({ pkg, label }) => (
        <PackageCard key={pkg.id} label={label} onSelect={() => setSelectedId(pkg.id)} pkg={pkg} selected={selectedId === pkg.id} />
      ))}
    </div>
  );
}

// Same rule as the API (apps/api/src/products.ts customQuote): the per-GB price of the biggest
// package not larger than the amount. Shown for guidance only; the API sets the real price.
function tierFor(product: Product, gb: number) {
  const sorted = [...product.packages].sort((a, b) => a.gb - b.gb);
  return [...sorted].reverse().find((p) => p.gb <= gb) ?? sorted[0];
}

// Floating: sticks to the bottom of the screen while the packages above it scroll by.
function CustomAmount({ product, floating }: { product: Product; floating?: boolean }) {
  const range = product.customGb!;
  const [value, setValue] = useState("20");
  const gb = Number(value);
  const valid = Number.isInteger(gb) && gb >= range.min && gb <= range.max;
  const tier = valid ? tierFor(product, gb) : undefined;
  const inputId = `custom-gb-${product.id}`;

  const checkoutUrl = `/checkout?product=${encodeURIComponent(product.id)}&gb=${gb}`;

  return (
    <div className={`pkg-custom${floating ? " is-floating" : ""}`}>
      <div className="pkg-custom-copy">
        <h3>Need a different amount?</h3>
        <p>Choose any amount from {range.min} to {range.max} GB. The more you buy, the lower the price per GB.</p>
      </div>
      <div className="pkg-custom-form">
          <label className="pkg-custom-input" htmlFor={inputId}>
            <span className="sr-only">Traffic in GB</span>
            <button aria-label="Less" disabled={!valid || gb <= range.min} onClick={() => setValue(String(Math.max(range.min, gb - 1)))} type="button">−</button>
            <input id={inputId} inputMode="numeric" max={range.max} min={range.min} onChange={(e) => setValue(e.target.value.replace(/\D/g, ""))} value={value} />
            <span>GB</span>
            <button aria-label="More" disabled={!valid || gb >= range.max} onClick={() => setValue(String(Math.min(range.max, gb + 1)))} type="button">+</button>
          </label>
          <div className="pkg-custom-quote" aria-live="polite">
            {tier ? <><strong>{money(tier.pricePerGb * gb)}</strong><span>{money(tier.pricePerGb)}/GB · valid {tier.validDays} days</span></>
              : <span className="pkg-custom-hint">Enter {range.min}–{range.max} GB</span>}
          </div>
          {valid
            ? <a className="pkg-buy pkg-custom-buy" href={checkoutUrl}>Buy Now <ArrowRightIcon /></a>
            : <button className="pkg-buy pkg-custom-buy" disabled type="button">Buy Now <ArrowRightIcon /></button>}
        </div>
    </div>
  );
}

function Skeletons() {
  return <div className="pkg-grid">{Array.from({ length: 5 }, (_, i) => <div aria-hidden="true" className="pkg pkg-skeleton" key={i} />)}</div>;
}

// Landing page: packages marked `featured`.
export function FeaturedPackages() {
  const { products, error } = useProducts();
  const featured = (products ?? []).flatMap((p) => p.packages.filter((k) => k.featured).map((pkg) => ({ pkg, product: p })));
  const mixed = new Set(featured.map((f) => f.product.id)).size > 1;

  return (
    <section aria-busy={!products && !error} aria-labelledby="products-title" className="products-section" id="products">
      <div className="products-head">
        <span className="reviews-eyebrow">Pricing</span>
        <h2 id="products-title">Pick your <em>traffic package</em></h2>
        <p>The more GB you buy, the less you pay per GB. Each order gets its own proxy login, ready in your dashboard.</p>
      </div>
      {error ? <p className="products-status" role="alert">{error}</p>
        : !products ? <Skeletons />
        : <PackageGrid items={featured.map(({ pkg, product }) => ({ pkg, label: mixed ? product.name : undefined }))} />}
      <div className="products-more"><a className="button button-outline-dark" href="/products">View all products <ArrowRightIcon /></a></div>
    </section>
  );
}

// /products page: every product, one tab each.
export function ProductsCatalog() {
  const { products, error } = useProducts();
  const [tab, setTab] = useState<string | null>(null);
  const current = products?.find((p) => p.id === tab) ?? products?.[0];

  return (
    <section aria-busy={!products && !error} aria-labelledby="catalog-title" className="products-section products-page">
      <div className="products-head">
        <span className="reviews-eyebrow">Products</span>
        <h1 id="catalog-title">Choose your <em>proxy type</em></h1>
        <p>Pay per GB. Each order gets its own proxy login and password, ready in your dashboard.</p>
      </div>
      {error ? <p className="products-status" role="alert">{error}</p> : !products || !current ? <Skeletons /> : (
        <>
          <div aria-label="Proxy type" className="pkg-tabs" role="tablist">
            {products.map((p) => (
              <button aria-controls="pkg-panel" aria-selected={p.id === current.id} className={p.id === current.id ? "is-on" : undefined} id={`tab-${p.id}`} key={p.id} onClick={() => setTab(p.id)} role="tab" type="button">
                {p.name}{p.packages.length === 0 && <small>Soon</small>}
              </button>
            ))}
          </div>
          <div aria-labelledby={`tab-${current.id}`} id="pkg-panel" role="tabpanel">
            <p className="pkg-intro">{current.tagline} <span>{current.features.join(" · ")}</span></p>
            {current.packages.length > 0
              ? <>
                  <PackageGrid items={current.packages.map((pkg) => ({ pkg }))} key={`grid-${current.id}`} />
                  {current.customGb && <CustomAmount floating key={`custom-${current.id}`} product={current} />}
                </>
              : <p className="products-status is-soon">{current.name} packages are coming soon.</p>}
          </div>
        </>
      )}
    </section>
  );
}
