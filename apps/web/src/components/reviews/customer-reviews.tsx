"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api, savedOrders, type Review, type ReviewSummary } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { Avatar } from "../avatar";
import { openAuth } from "../site-header";
import "./reviews.css";

const SHOW_STEP = 6;

function date(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}

export function Stars({ value, size = 18 }: { value: number; size?: number }) {
  return (
    <span aria-label={`${value} out of 5 stars`} className="rv-stars" role="img" style={{ fontSize: size }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span aria-hidden="true" className={n <= Math.round(value) ? "is-on" : undefined} key={n}>★</span>
      ))}
    </span>
  );
}

const LABELS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];

function StarPicker({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div className="rv-picker">
      <div className="rv-picker-stars" onMouseLeave={() => setHover(0)} role="radiogroup" aria-label="Your rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button aria-checked={value === n} aria-label={`${n} star${n > 1 ? "s" : ""}`} className={n <= shown ? "is-on" : undefined} key={n}
            onClick={() => onChange(n)} onMouseEnter={() => setHover(n)} role="radio" type="button">★</button>
        ))}
      </div>
      <span className="rv-picker-label">{shown ? LABELS[shown] : "Tap a star to rate"}</span>
    </div>
  );
}

export type ReviewOrder = { id: string; token: string; productName?: string };

// Opens after a purchase (with that order), or from "Write a review".
export function ReviewModal({ order, onClose, onPosted, afterPurchase }: { order?: ReviewOrder | null; onClose: () => void; onPosted?: (r: Review) => void; afterPurchase?: boolean }) {
  const { data: session, isPending } = useSession();
  // Without an explicit order, use the newest order this browser placed: that makes it a verified review.
  const [proof] = useState<ReviewOrder | null>(() => {
    if (order) return order;
    const saved = savedOrders()[0];
    return saved ? { id: saved.id, token: saved.accessToken } : null;
  });
  const [rating, setRating] = useState(0);
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (session?.user?.name) setName((n) => n || session.user.name);
  }, [session?.user?.name]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [onClose]);

  const canReview = Boolean(proof || session?.user);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!rating) return setError("Choose a star rating first.");
    setBusy(true);
    setError("");
    try {
      const review = await api.postReview({ rating, text, name: name.trim() || undefined, ...(proof ? { orderId: proof.id, orderToken: proof.token } : {}) });
      setDone(true);
      onPosted?.(review);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not post your review.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rv-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section aria-labelledby="rv-modal-title" aria-modal="true" className="rv-modal" role="dialog">
        <button aria-label="Close" className="rv-close" onClick={onClose} type="button">×</button>
        {done ? (
          <div className="rv-thanks">
            <span className="rv-thanks-icon" aria-hidden="true">★</span>
            <h2 id="rv-modal-title">Thank you!</h2>
            <p>Your review is live. It helps other customers choose with confidence.</p>
            <button className="rv-btn" onClick={onClose} type="button">Done</button>
          </div>
        ) : !canReview && !isPending ? (
          <div className="rv-thanks">
            <h2 id="rv-modal-title">Share your experience</h2>
            <p>Reviews come from customers. Log in or buy a package to leave one.</p>
            <div className="rv-actions">
              <button className="rv-btn" onClick={() => { onClose(); openAuth("signin"); }} type="button">Log in</button>
              <a className="rv-btn is-ghost" href="/products">See packages</a>
            </div>
          </div>
        ) : (
          <form onSubmit={submit}>
            <p className="rv-modal-eyebrow">{afterPurchase ? "Order placed · thank you!" : "Write a review"}</p>
            <h2 id="rv-modal-title">{afterPurchase ? "How was buying from us?" : "Rate Dataimplus"}</h2>
            <p className="rv-modal-sub">{afterPurchase ? "Takes 20 seconds and helps other customers a lot." : "Tell others what you liked and what we can do better."}</p>
            <StarPicker onChange={(n) => { setRating(n); setError(""); }} value={rating} />
            <label className="rv-field">Your name
              <input autoComplete="name" maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Shown with your review" value={name} />
            </label>
            <label className="rv-field">Your review
              <textarea maxLength={1000} minLength={10} onChange={(e) => setText(e.target.value)} placeholder="Speed, stability, support, checkout…" required rows={4} value={text} />
              <small>{text.trim().length}/1000</small>
            </label>
            {proof && <p className="rv-verified-note"><Check /> Posted as a verified purchase</p>}
            {error && <p className="rv-error" role="alert">{error}</p>}
            <div className="rv-actions">
              <button className="rv-btn" disabled={busy || !rating || text.trim().length < 10} type="submit">{busy ? "Posting…" : "Post review"}</button>
              <button className="rv-btn is-ghost" onClick={onClose} type="button">{afterPurchase ? "Maybe later" : "Cancel"}</button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}

function Check() {
  return <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="currentColor" /><path d="m7.5 12.3 3 3 6-6.3" fill="none" stroke="#fff" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.6" /></svg>;
}

function ReviewCard({ review, onLike }: { review: Review; onLike: (id: string) => void }) {
  const long = review.text.length > 280;
  const [open, setOpen] = useState(false);
  return (
    <li className="rv-card">
      <div className="rv-card-top">
        <Stars size={16} value={review.rating} />
        <span className="rv-date">{date(review.createdAt)}</span>
      </div>
      <p className="rv-text">{long && !open ? `${review.text.slice(0, 280)}…` : review.text}
        {long && <button className="rv-more" onClick={() => setOpen(!open)} type="button">{open ? "Show less" : "Read more"}</button>}
      </p>
      {review.reply && (
        <div className="rv-reply">
          <p className="rv-reply-head"><span className="rv-reply-badge">Dataimplus</span> replied · {date(review.reply.at)}</p>
          <p>{review.reply.text}</p>
        </div>
      )}
      <div className="rv-author">
        <Avatar className="rv-avatar" image={review.image} name={review.name} />
        <div>
          <strong>{review.name}</strong>
          <small>{review.verified ? <span className="rv-verified"><Check /> Verified purchase</span> : "Customer"}{review.productName ? ` · ${review.productName}` : ""}</small>
        </div>
        <button aria-label={review.liked ? "Remove like" : "Like this review"} aria-pressed={review.liked} className={`rv-like${review.liked ? " is-on" : ""}`} onClick={() => onLike(review.id)} type="button">
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M7 10v11H3.5a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1H7Zm0 0 4.2-7.3a1.9 1.9 0 0 1 3.5 1.2L14 9h5.4a2 2 0 0 1 2 2.3l-1.3 8a2 2 0 0 1-2 1.7H7" /></svg>
          {review.likes > 0 && <span>{review.likes}</span>}
          <span className="sr-only">{review.likes} likes</span>
        </button>
      </div>
    </li>
  );
}

export function CustomerReviews() {
  const [data, setData] = useState<{ reviews: Review[]; summary: ReviewSummary } | null>(null);
  const [error, setError] = useState("");
  const [sort, setSort] = useState<"new" | "top">("new");
  const [shown, setShown] = useState(SHOW_STEP);
  const [writing, setWriting] = useState(false);

  const load = useCallback(() => {
    api.reviews(sort).then((d) => { setData(d); setError(""); }).catch(() => setError("Reviews could not be loaded right now."));
  }, [sort]);
  useEffect(load, [load]);

  async function like(id: string) {
    // Update straight away; the server answer then sets the real count.
    setData((d) => d && { ...d, reviews: d.reviews.map((r) => r.id === id ? { ...r, liked: !r.liked, likes: r.likes + (r.liked ? -1 : 1) } : r) });
    try {
      const res = await api.likeReview(id);
      setData((d) => d && { ...d, reviews: d.reviews.map((r) => r.id === id ? { ...r, ...res } : r) });
    } catch {
      load();
    }
  }

  const summary = data?.summary;
  const list = data?.reviews ?? [];

  return (
    <section aria-labelledby="rv-title" className="rv-section" id="reviews">
      <div className="rv-head">
        <span className="reviews-eyebrow">Reviews</span>
        <h2 id="rv-title">What our <em>customers</em> say</h2>
      </div>

      <div className="rv-layout">
        <aside className="rv-summary">
          {summary && summary.count > 0 ? (
            <>
              <p className="rv-average"><strong>{summary.average.toFixed(1)}</strong><span>/ 5</span></p>
              <Stars size={22} value={summary.average} />
              <p className="rv-count">Based on {summary.count} review{summary.count === 1 ? "" : "s"}</p>
              <ul className="rv-breakdown">
                {summary.breakdown.map((b) => (
                  <li key={b.stars}>
                    <span>{b.stars}★</span>
                    <span className="rv-breakdown-bar"><span style={{ width: `${summary.count ? (b.count / summary.count) * 100 : 0}%` }} /></span>
                    <span className="rv-breakdown-n">{b.count}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="rv-count">{data ? "No reviews yet. Be the first to share your experience." : "Loading reviews…"}</p>
          )}
          <button className="rv-btn rv-write" onClick={() => setWriting(true)} type="button">Write a review</button>
        </aside>

        <div className="rv-main">
          {list.length > 1 && (
            <div className="rv-sort" role="tablist" aria-label="Sort reviews">
              <button aria-selected={sort === "new"} className={sort === "new" ? "is-on" : undefined} onClick={() => setSort("new")} role="tab" type="button">Newest</button>
              <button aria-selected={sort === "top"} className={sort === "top" ? "is-on" : undefined} onClick={() => setSort("top")} role="tab" type="button">Most liked</button>
            </div>
          )}
          {error ? <p className="rv-empty" role="alert">{error}</p>
            : !data ? <div className="rv-skeleton" aria-busy="true" />
            : list.length === 0 ? <p className="rv-empty">Reviews from customers will appear here.</p>
            : (
              <>
                <ul className="rv-list">{list.slice(0, shown).map((r) => <ReviewCard key={r.id} onLike={like} review={r} />)}</ul>
                {list.length > shown && <button className="rv-btn is-ghost rv-show-more" onClick={() => setShown((n) => n + SHOW_STEP)} type="button">Show more reviews</button>}
              </>
            )}
        </div>
      </div>

      {writing && <ReviewModal onClose={() => setWriting(false)} onPosted={() => load()} />}
    </section>
  );
}
