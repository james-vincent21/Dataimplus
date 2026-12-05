"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { adminApi, adminEvents, type Activity, type ActivityType } from "@/lib/api";

const SEEN_KEY = "dataimplus-admin-seen";
const MUTE_KEY = "dataimplus-admin-mute";

export const activityIcon: Record<ActivityType, string> = {
  "order.created": "🛒", "order.paid": "💰", "order.activated": "✅", "order.failed": "⚠️", "order.cancelled": "✖️",
  "order.reservation_expired": "⏱️", "order.expired": "⌛", "product.added": "➕", "product.removed": "🗑️", "product.updated": "✏️",
  "package.added": "➕", "package.removed": "🗑️", "package.updated": "✏️", "review.created": "⭐", "customer.signup": "👤",
  "admin.added": "🛡️", "admin.removed": "🛡️", "admin.signin": "🔑", "admin.test": "🔔",
};

export function timeAgo(iso: string) {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// Two-note chime made with Web Audio (no sound file needed). Payments get a brighter one.
function chime(kind: ActivityType) {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const notes = kind === "order.paid" ? [784, 1047, 1319] : kind === "order.failed" || kind === "order.reservation_expired" ? [523, 392] : [659, 988];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = ctx.currentTime + i * 0.13;
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.4);
    });
    setTimeout(() => ctx.close(), 1200);
  } catch { /* audio not available */ }
}

// Keeps the admin panel live: notifications, unread count, sound, and a tick that tabs use to reload.
export function useAdminLive(adminKey: string) {
  const [items, setItems] = useState<Activity[]>([]);
  const [seen, setSeen] = useState<string>(() => (typeof window === "undefined" ? "" : localStorage.getItem(SEEN_KEY) ?? new Date().toISOString()));
  const [muted, setMuted] = useState(() => typeof window !== "undefined" && localStorage.getItem(MUTE_KEY) === "1");
  const [connected, setConnected] = useState(false);
  const [tick, setTick] = useState(0);
  const [toast, setToast] = useState<Activity | null>(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  useEffect(() => {
    if (!localStorage.getItem(SEEN_KEY)) localStorage.setItem(SEEN_KEY, seen);
    adminApi.activity(adminKey, 200).then((list) => setItems(list.filter((a) => a.notify).slice(0, 50))).catch(() => {});
    let toastTimer: ReturnType<typeof setTimeout>;
    const stop = adminEvents(adminKey, (a) => {
      setTick((t) => t + 1);
      if (!a.notify) return;
      setItems((list) => [a, ...list.filter((x) => x.id !== a.id)].slice(0, 50));
      setToast(a);
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => setToast(null), 6000);
      if (!mutedRef.current) chime(a.type);
    }, setConnected);
    return () => { stop(); clearTimeout(toastTimer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminKey]);

  const unread = items.filter((a) => a.at > seen).length;

  useEffect(() => {
    const base = "Admin — Dataimplus";
    document.title = unread ? `(${unread}) ${base}` : base;
  }, [unread]);

  const markAllRead = useCallback(() => {
    const now = new Date().toISOString();
    localStorage.setItem(SEEN_KEY, now);
    setSeen(now);
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((m) => {
      localStorage.setItem(MUTE_KEY, m ? "0" : "1");
      if (m) chime("order.created"); // let them hear it's back on
      return !m;
    });
  }, []);

  return { items, unread, seen, muted, connected, tick, toast, dismissToast: () => setToast(null), markAllRead, toggleMute };
}

export function NotificationBell({ live, onOpenRef, onTest }: { live: ReturnType<typeof useAdminLive>; onOpenRef: (ref: string | null, type: ActivityType) => void; onTest?: () => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);

  return (
    <div className="ad-bell-wrap" ref={box}>
      <span className={`ad-live${live.connected ? " is-on" : ""}`} title={live.connected ? "Live updates on" : "Reconnecting…"}><span /> {live.connected ? "Live" : "Offline"}</span>
      <button aria-label="Sound" className="ad-icon-btn" onClick={live.toggleMute} title={live.muted ? "Sound off" : "Sound on"} type="button">{live.muted ? "🔕" : "🔔"}</button>
      <button aria-expanded={open} aria-label={`Notifications${live.unread ? `, ${live.unread} unread` : ""}`} className="ad-bell" onClick={() => setOpen((o) => !o)} type="button">
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M18 16v-5a6 6 0 1 0-12 0v5l-2 2h16l-2-2Z" /><path d="M10 20a2 2 0 0 0 4 0" /></svg>
        {live.unread > 0 && <span className="ad-bell-count">{live.unread > 99 ? "99+" : live.unread}</span>}
      </button>
      {open && (
        <div className="ad-notes" role="dialog" aria-label="Notifications">
          <div className="ad-notes-head">
            <strong>Notifications</strong>
            <span className="ad-row">
              {onTest && <button className="ad-link" onClick={onTest} title="Sends a notification with sound to every open admin panel" type="button">Send test</button>}
              <button className="ad-link" disabled={!live.unread} onClick={live.markAllRead} type="button">Mark all read</button>
            </span>
          </div>
          {live.items.length === 0 ? <p className="ad-empty">Nothing yet. New orders, payments, reviews and sign-ups show up here.</p> : (
            <ul>
              {live.items.map((a) => (
                <li key={a.id}>
                  <button className={a.at > live.seen ? "is-unread" : undefined} onClick={() => { setOpen(false); onOpenRef(a.ref, a.type); }} type="button">
                    <span className="ad-note-icon" aria-hidden="true">{activityIcon[a.type]}</span>
                    <span><span className="ad-note-msg">{a.message}</span><small>{timeAgo(a.at)}</small></span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export function LiveToast({ live, onOpenRef }: { live: ReturnType<typeof useAdminLive>; onOpenRef: (ref: string | null, type: ActivityType) => void }) {
  const a = live.toast;
  if (!a) return null;
  return (
    <div className="ad-toast" role="status">
      <span className="ad-note-icon" aria-hidden="true">{activityIcon[a.type]}</span>
      <button className="ad-toast-body" onClick={() => { live.dismissToast(); onOpenRef(a.ref, a.type); }} type="button">{a.message}</button>
      <button aria-label="Dismiss" className="ad-toast-x" onClick={live.dismissToast} type="button">×</button>
    </div>
  );
}
