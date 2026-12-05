"use client";

import { useCallback, useEffect, useState } from "react";
import { adminApi, type AdminReview, type ReviewSummary } from "@/lib/api";

function message(e: unknown) {
  return e instanceof Error ? e.message : "Something went wrong.";
}
function date(iso: string) {
  return new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
}

function ReviewRow({ adminKey, review, onChange, onDelete }: { adminKey: string; review: AdminReview; onChange: (r: AdminReview) => void; onDelete: (id: string) => void }) {
  const [reply, setReply] = useState(review.reply?.text ?? "");
  const [editing, setEditing] = useState(!review.reply);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(patch: { reply?: string | null; hidden?: boolean }) {
    setBusy(true);
    setError("");
    try {
      const updated = await adminApi.updateReview(adminKey, review.id, patch);
      onChange(updated);
      if ("reply" in patch) setEditing(!updated.reply);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete the review by ${review.name}? This cannot be undone.`)) return;
    setBusy(true);
    try {
      await adminApi.deleteReview(adminKey, review.id);
      onDelete(review.id);
    } catch (e) {
      setError(message(e));
      setBusy(false);
    }
  }

  return (
    <article className={`ad-review${review.hidden ? " is-hidden" : ""}`}>
      <div className="ad-review-head">
        <span className="ad-review-stars" aria-label={`${review.rating} out of 5 stars`}>{"★".repeat(review.rating)}<span>{"★".repeat(5 - review.rating)}</span></span>
        <strong>{review.name}</strong>
        {review.verified && <span className="ad-pill ad-pill-ok">Verified · {review.orderId}</span>}
        {review.hidden && <span className="ad-pill">Hidden</span>}
        <span className="ad-muted ad-push">👍 {review.likes} · {date(review.createdAt)}</span>
      </div>
      <p className="ad-review-text">{review.text}</p>

      {editing ? (
        <div className="ad-review-reply">
          <textarea className="ad-input" maxLength={1000} onChange={(e) => setReply(e.target.value)} placeholder="Write a public reply as Dataimplus…" rows={3} value={reply} />
          <div className="ad-row">
            <button className="ad-btn ad-btn-primary" disabled={busy || !reply.trim()} onClick={() => save({ reply })} type="button">{review.reply ? "Save reply" : "Post reply"}</button>
            {review.reply && <button className="ad-btn" disabled={busy} onClick={() => { setReply(review.reply!.text); setEditing(false); }} type="button">Cancel</button>}
          </div>
        </div>
      ) : review.reply && (
        <div className="ad-review-reply is-posted">
          <p className="ad-muted">Your reply · {date(review.reply.at)}</p>
          <p>{review.reply.text}</p>
          <div className="ad-row">
            <button className="ad-btn" disabled={busy} onClick={() => setEditing(true)} type="button">Edit reply</button>
            <button className="ad-btn ad-btn-danger" disabled={busy} onClick={() => { setReply(""); save({ reply: null }); }} type="button">Remove reply</button>
          </div>
        </div>
      )}

      <div className="ad-row ad-review-actions">
        <button className="ad-btn" disabled={busy} onClick={() => save({ hidden: !review.hidden })} type="button">{review.hidden ? "Show on site" : "Hide from site"}</button>
        <button className="ad-btn ad-btn-danger" disabled={busy} onClick={remove} type="button">Delete</button>
      </div>
      {error && <p className="ad-error" role="alert">{error}</p>}
    </article>
  );
}

export function ReviewsTab({ adminKey }: { adminKey: string }) {
  const [reviews, setReviews] = useState<AdminReview[] | null>(null);
  const [summary, setSummary] = useState<ReviewSummary | null>(null);
  const [filter, setFilter] = useState<"all" | "unanswered" | "hidden">("all");
  const [error, setError] = useState("");

  const load = useCallback(() => {
    setError("");
    adminApi.reviews(adminKey).then((d) => { setReviews(d.reviews); setSummary(d.summary); }).catch((e) => setError(message(e)));
  }, [adminKey]);
  useEffect(load, [load]);

  const unanswered = reviews?.filter((r) => !r.reply && !r.hidden).length ?? 0;
  const hidden = reviews?.filter((r) => r.hidden).length ?? 0;
  const shown = (reviews ?? []).filter((r) => filter === "all" || (filter === "unanswered" ? !r.reply && !r.hidden : r.hidden));

  return (
    <section className="ad-card">
      <div className="ad-section-head">
        <div>
          <h2>Customer reviews</h2>
          <p className="ad-muted">{summary && summary.count > 0 ? `${summary.average.toFixed(1)} ★ average from ${summary.count} public review${summary.count === 1 ? "" : "s"}.` : "Reviews customers post appear here. Replies are shown publicly under the review."}</p>
        </div>
        <button className="ad-btn" onClick={load} type="button">Refresh</button>
      </div>
      <div className="ad-tabs">
        <button className={filter === "all" ? "is-on" : undefined} onClick={() => setFilter("all")} type="button">All <small>{reviews?.length ?? 0}</small></button>
        <button className={filter === "unanswered" ? "is-on" : undefined} onClick={() => setFilter("unanswered")} type="button">Needs reply <small>{unanswered}</small></button>
        <button className={filter === "hidden" ? "is-on" : undefined} onClick={() => setFilter("hidden")} type="button">Hidden <small>{hidden}</small></button>
      </div>
      {error && <p className="ad-error" role="alert">{error}</p>}
      {!reviews ? <p className="ad-muted">Loading…</p>
        : shown.length === 0 ? <p className="ad-empty">No reviews here.</p>
        : <div className="ad-reviews">{shown.map((r) => (
            <ReviewRow adminKey={adminKey} key={r.id} onChange={(u) => setReviews((list) => list!.map((x) => (x.id === u.id ? u : x)))}
              onDelete={(id) => setReviews((list) => list!.filter((x) => x.id !== id))} review={r} />
          ))}</div>}
    </section>
  );
}
