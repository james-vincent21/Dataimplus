"use client";

import type { Who } from "@/lib/api";
import { Avatar } from "../avatar";

// Customer name with photo; click opens their customer page.
export function WhoChip({ who, onOpen, compact }: { who: Who | null | undefined; onOpen?: (email: string) => void; compact?: boolean }) {
  if (!who || (!who.name && !who.email)) return <span className="ad-who is-guest"><span className="ad-avatar ad-avatar-xs" aria-hidden="true">?</span><span>Guest</span></span>;
  const label = who.name || who.email;
  return (
    <span className="ad-who">
      <Avatar className="ad-avatar ad-avatar-xs" image={who.image} name={label} />
      <span className="ad-who-text">
        {onOpen && who.email ? <button className="ad-link" onClick={(e) => { e.stopPropagation(); onOpen(who.email); }} type="button">{label}</button> : <strong>{label}</strong>}
        {!compact && who.email && who.name && <small>{who.email}</small>}
      </span>
    </span>
  );
}

// Search box used across the admin: name, email, order id, invoice, code or account id.
export function FilterBox({ value, onChange, placeholder = "Filter by name, email or ID…" }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <span className="ad-filter">
      <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      <input aria-label={placeholder} className="ad-input" onChange={(e) => onChange(e.target.value)} placeholder={placeholder} type="search" value={value} />
      {value && <button aria-label="Clear filter" className="ad-filter-x" onClick={() => onChange("")} type="button">×</button>}
    </span>
  );
}
