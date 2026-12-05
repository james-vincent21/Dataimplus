// Proxy products, one per DataImpulse reseller `pool_type`, each sold as fixed GB packages.
// pool_type cannot be changed after a sub-user is created, so every order gets its own sub-user.
//
// The live catalog is stored in data/products.json and edited from the admin panel (/admin).
// `defaultProducts` below is only used the first time, when that file does not exist yet.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { config } from "./config.js";
import { mongoStore } from "./db.js";

export const POOL_TYPES = ["residential", "residential_premium", "mobile", "datacenter"] as const;
export type PoolType = (typeof POOL_TYPES)[number];

export type Package = {
  id: string; // stable, used by orders
  gb: number;
  pricePerGb: number; // selling price in USD
  originalPricePerGb?: number; // shown struck through; "SAVE x%" is worked out from it
  bonusGb?: number; // extra GB added free on activation
  validDays: number; // traffic is removed this many days after activation
  ribbon?: { text: string; tag?: string }; // dark banner above the card, optional red tag on its left
  highlight?: boolean; // green border + filled button
  featured?: boolean; // also shown on the landing page
  showSave?: boolean; // show the "SAVE x%" pill
  savePercent?: number; // shown instead of the worked-out percentage when set
  stock?: number; // how many can still be sold; omit for unlimited. Unpaid orders hold stock for 20 minutes.
};

export type Product = {
  id: string; // stable slug; several products may share a pool type
  poolType: PoolType;
  name: string;
  tagline: string;
  features: string[];
  packages: Package[]; // empty = "Coming soon"
  customGb?: { min: number; max: number }; // lets customers type their own GB amount; omit to turn off
};

const defaultProducts: Product[] = [
  {
    id: "residential",
    poolType: "residential",
    name: "Residential",
    tagline: "Real home IPs for scraping, SEO and price monitoring.",
    features: ["195+ countries", "Rotating and sticky sessions", "Country, state, city, ZIP and ASN targeting"],
    customGb: { min: 1, max: 1000 },
    packages: [
      { id: "res-2", gb: 2, pricePerGb: 2, originalPricePerGb: 2.5, validDays: 90, featured: true },
      { id: "res-10", gb: 10, pricePerGb: 1.5, originalPricePerGb: 1.5, bonusGb: 5, validDays: 90, featured: true, ribbon: { text: "Newbie First Purchase" } },
      { id: "res-60", gb: 60, pricePerGb: 1, originalPricePerGb: 1.43, validDays: 90, featured: true },
      { id: "res-150", gb: 150, pricePerGb: 0.8, originalPricePerGb: 1.3, validDays: 90, featured: true, highlight: true, showSave: true, ribbon: { text: "Limited-Time Offer", tag: "Black Friday" } },
      { id: "res-350", gb: 350, pricePerGb: 0.7, originalPricePerGb: 1, validDays: 90, featured: true, showSave: true },
    ],
  },
  {
    id: "residential-premium",
    poolType: "residential_premium",
    name: "Premium Residential",
    tagline: "Higher-quality residential IPs for strict targets.",
    features: ["Cleaner, higher-trust IP pool", "Rotating and sticky sessions", "Country, state, city, ZIP and ASN targeting"],
    packages: [],
  },
  {
    id: "mobile",
    poolType: "mobile",
    name: "Mobile",
    tagline: "4G/5G carrier IPs for social and app traffic.",
    features: ["Real mobile carrier IPs", "Rotating and sticky sessions", "Country and ASN targeting"],
    packages: [],
  },
  {
    id: "datacenter",
    poolType: "datacenter",
    name: "Datacenter",
    tagline: "Fast, low-cost IPs for high-volume tasks.",
    features: ["Fastest speeds", "Rotating and sticky sessions", "Country targeting"],
    packages: [],
  },
];

// ---------- Store ----------

const file = resolve(config.productsFile);
// Loaded on first use: validateCatalog is defined further down this file.
let catalog: Product[] | null = null;
const store = mongoStore<Product>("products", config.productsFile, { reorderable: true });

// Called once at startup. An empty database starts with the default catalog.
export async function loadProducts() {
  const list = await store.load();
  if (!list) return;
  const parsed = list.length ? validateCatalog(list) : null;
  if (typeof parsed === "string") console.error(`Products in MongoDB are invalid (${parsed}); using defaults.`);
  catalog = parsed && typeof parsed !== "string" ? parsed : structuredClone(defaultProducts);
  if (!list.length) store.save(catalog);
}

function load(): Product[] {
  try {
    const parsed = validateCatalog(JSON.parse(readFileSync(file, "utf8")));
    if (typeof parsed === "string") throw new Error(parsed);
    return parsed;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") console.error(`Could not read ${file}, using defaults:`, err);
    return structuredClone(defaultProducts);
  }
}

export function getProducts(): Product[] {
  return (catalog ??= load());
}

export function saveProducts(next: Product[]) {
  if (store.enabled) {
    store.save(next);
    catalog = next;
    return;
  }
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(next, null, 2));
  renameSync(tmp, file);
  catalog = next;
}

// ---------- Validation (admin input) ----------

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isInt = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
const isNum = (v: unknown, min: number, max: number): v is number => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
const isStr = (v: unknown, max: number, min = 0): v is string => typeof v === "string" && v.trim().length >= min && v.length <= max;

// Returns a clean catalog, or an error message saying what is wrong.
export function validateCatalog(input: unknown): Product[] | string {
  if (!Array.isArray(input)) return "Products must be a list.";
  const seenProductIds = new Set<string>();
  const seenIds = new Set<string>();
  const out: Product[] = [];

  for (const [i, raw] of input.entries()) {
    const at = `Product ${i + 1}`;
    if (!isObj(raw)) return `${at} is not valid.`;
    if (!POOL_TYPES.includes(raw.poolType as PoolType)) return `${at}: pool type must be one of ${POOL_TYPES.join(", ")}.`;
    // Catalogs saved before products had IDs used the pool type as the ID.
    const productId = raw.id ?? String(raw.poolType).replace("_", "-");
    if (typeof productId !== "string" || !/^[a-z0-9-]{1,40}$/.test(productId)) return `${at}: product ID must be 1–40 lowercase letters, numbers or dashes.`;
    if (seenProductIds.has(productId)) return `${at}: product ID "${productId}" is used twice.`;
    seenProductIds.add(productId);
    if (!isStr(raw.name, 60, 1)) return `${at}: name is required (max 60 characters).`;
    if (!isStr(raw.tagline, 200)) return `${at}: tagline is too long (max 200).`;
    // Blank lines in the admin textarea are ignored.
    const features = Array.isArray(raw.features) ? raw.features.filter((f) => !(typeof f === "string" && f.trim() === "")) : null;
    if (!features || features.length > 12 || !features.every((f) => isStr(f, 100, 1))) return `${at}: features must be up to 12 lines of at most 100 characters.`;

    let customGb: Product["customGb"];
    if (raw.customGb != null) {
      if (!isObj(raw.customGb) || !isInt(raw.customGb.min, 1, 100000) || !isInt(raw.customGb.max, 1, 100000) || raw.customGb.min > raw.customGb.max) return `${at}: custom amount needs a whole-number min and max (min ≤ max).`;
      customGb = { min: raw.customGb.min, max: raw.customGb.max };
    }

    if (!Array.isArray(raw.packages) || raw.packages.length > 30) return `${at}: up to 30 packages.`;
    const packages: Package[] = [];
    for (const [j, p] of raw.packages.entries()) {
      const pat = `${raw.name} package ${j + 1}`;
      if (!isObj(p)) return `${pat} is not valid.`;
      if (typeof p.id !== "string" || !/^[a-z0-9-]{1,40}$/.test(p.id)) return `${pat}: ID must be 1–40 lowercase letters, numbers or dashes.`;
      if (seenIds.has(p.id)) return `${pat}: ID "${p.id}" is used twice.`;
      seenIds.add(p.id);
      if (!isInt(p.gb, 1, 100000)) return `${pat}: GB must be a whole number from 1.`;
      if (!isNum(p.pricePerGb, 0.01, 1000)) return `${pat}: price per GB must be between 0.01 and 1000.`;
      if (p.originalPricePerGb != null && !isNum(p.originalPricePerGb, 0.01, 1000)) return `${pat}: old price must be between 0.01 and 1000.`;
      if (p.bonusGb != null && !isInt(p.bonusGb, 0, 100000)) return `${pat}: bonus GB must be a whole number.`;
      if (!isInt(p.validDays, 1, 3650)) return `${pat}: valid days must be 1–3650.`;
      if (p.stock != null && !isInt(p.stock, 0, 1_000_000)) return `${pat}: stock must be a whole number (leave empty for unlimited).`;
      if (p.savePercent != null && !isInt(p.savePercent, 1, 99)) return `${pat}: SAVE % must be a whole number from 1 to 99.`;
      let ribbon: Package["ribbon"];
      if (p.ribbon != null) {
        if (!isObj(p.ribbon) || !isStr(p.ribbon.text, 40, 1) || (p.ribbon.tag != null && !isStr(p.ribbon.tag, 20))) return `${pat}: banner text is required (max 40) and tag max 20.`;
        ribbon = { text: p.ribbon.text.trim(), ...(isStr(p.ribbon.tag, 20, 1) ? { tag: p.ribbon.tag.trim() } : {}) };
      }
      packages.push({
        id: p.id,
        gb: p.gb,
        pricePerGb: p.pricePerGb,
        ...(p.originalPricePerGb != null ? { originalPricePerGb: p.originalPricePerGb as number } : {}),
        ...(p.bonusGb ? { bonusGb: p.bonusGb as number } : {}),
        validDays: p.validDays,
        ...(ribbon ? { ribbon } : {}),
        ...(p.highlight === true ? { highlight: true } : {}),
        ...(p.featured === true ? { featured: true } : {}),
        ...(p.showSave === true ? { showSave: true } : {}),
        ...(p.savePercent != null ? { savePercent: p.savePercent as number } : {}),
        ...(p.stock != null ? { stock: p.stock as number } : {}),
      });
    }

    out.push({
      id: productId,
      poolType: raw.poolType as PoolType,
      name: raw.name.trim(),
      tagline: (raw.tagline as string).trim(),
      features: (features as string[]).map((f) => f.trim()),
      packages,
      ...(customGb ? { customGb } : {}),
    });
  }
  return out;
}

// ---------- Stock ----------

// Takes `qty` of a package's stock. Returns false when not enough is left. Unlimited packages always succeed.
export function takeStock(packageId: string, qty: number) {
  const found = findPackage(packageId);
  if (!found || found.pkg.stock === undefined) return true;
  if (found.pkg.stock < qty) return false;
  found.pkg.stock -= qty;
  saveProducts(getProducts());
  return true;
}

export function returnStock(packageId: string, qty: number) {
  const found = findPackage(packageId);
  if (!found || found.pkg.stock === undefined) return;
  found.pkg.stock += qty;
  saveProducts(getProducts());
}

// Human-readable list of what changed between two catalogs, for the activity log.
export function describeCatalogChanges(before: Product[], after: Product[]) {
  type Change = { type: "product.added" | "product.removed" | "product.updated" | "package.added" | "package.removed" | "package.updated"; message: string; ref: string };
  const out: Change[] = [];
  const money = (n: number) => `$${Number(n.toFixed(2))}`;
  const old = new Map(before.map((p) => [p.id, p]));
  const now = new Map(after.map((p) => [p.id, p]));
  for (const p of after) if (!old.has(p.id)) out.push({ type: "product.added", message: `Product added: ${p.name} (${p.packages.length} packages)`, ref: p.id });
  for (const p of before) if (!now.has(p.id)) out.push({ type: "product.removed", message: `Product removed: ${p.name}`, ref: p.id });
  for (const p of after) {
    const o = old.get(p.id);
    if (!o) continue;
    const details: string[] = [];
    if (o.name !== p.name) details.push(`name "${o.name}" → "${p.name}"`);
    if (o.tagline !== p.tagline || JSON.stringify(o.features) !== JSON.stringify(p.features)) details.push("description");
    if (JSON.stringify(o.customGb) !== JSON.stringify(p.customGb)) details.push("custom amount");
    if (details.length) out.push({ type: "product.updated", message: `${p.name}: ${details.join(", ")} changed`, ref: p.id });
    const oldPkgs = new Map(o.packages.map((k) => [k.id, k]));
    const newPkgs = new Map(p.packages.map((k) => [k.id, k]));
    for (const k of p.packages) {
      const was = oldPkgs.get(k.id);
      if (!was) { out.push({ type: "package.added", message: `${p.name}: package ${k.gb} GB added at ${money(k.pricePerGb)}/GB`, ref: k.id }); continue; }
      const d: string[] = [];
      if (was.pricePerGb !== k.pricePerGb) d.push(`price ${money(was.pricePerGb)} → ${money(k.pricePerGb)}/GB`);
      if (was.gb !== k.gb) d.push(`${was.gb} → ${k.gb} GB`);
      if (was.stock !== k.stock) d.push(`stock ${was.stock ?? "unlimited"} → ${k.stock ?? "unlimited"}`);
      if (was.validDays !== k.validDays) d.push(`valid ${was.validDays} → ${k.validDays} days`);
      if ((was.bonusGb ?? 0) !== (k.bonusGb ?? 0)) d.push(`bonus ${was.bonusGb ?? 0} → ${k.bonusGb ?? 0} GB`);
      const looks = ["ribbon", "highlight", "featured", "showSave", "savePercent", "originalPricePerGb"] as const;
      if (looks.some((f) => JSON.stringify(was[f]) !== JSON.stringify(k[f]))) d.push("display");
      if (d.length) out.push({ type: "package.updated", message: `${p.name} ${k.gb} GB: ${d.join(", ")}`, ref: k.id });
    }
    for (const k of o.packages) if (!newPkgs.has(k.id)) out.push({ type: "package.removed", message: `${p.name}: package ${k.gb} GB removed`, ref: k.id });
  }
  return out;
}

// ---------- Lookups ----------

export function findPackage(packageId: unknown): { product: Product; pkg: Package } | undefined {
  for (const product of getProducts()) {
    const pkg = product.packages.find((p) => p.id === packageId);
    if (pkg) return { product, pkg };
  }
  return undefined;
}

export function productById(id: unknown): Product | undefined {
  return getProducts().find((p) => p.id === id);
}

// Price for a custom GB amount: the per-GB price of the biggest package that is not larger than
// the amount (below the smallest package, the smallest package's price). Bonus GB is not included.
export function customQuote(product: Product, gb: number) {
  if (!product.customGb || product.packages.length === 0) return undefined;
  if (!Number.isInteger(gb) || gb < product.customGb.min || gb > product.customGb.max) return undefined;
  const sorted = [...product.packages].sort((a, b) => a.gb - b.gb);
  const tier = [...sorted].reverse().find((p) => p.gb <= gb) ?? sorted[0];
  return { pricePerGb: tier.pricePerGb, validDays: tier.validDays, total: Math.round(tier.pricePerGb * gb * 100) / 100 };
}
