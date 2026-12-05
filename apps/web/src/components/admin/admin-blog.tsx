"use client";

import { useCallback, useEffect, useState } from "react";
import { adminApi, type BlogInput, type BlogPost } from "@/lib/api";
import { Markdown } from "@/lib/markdown";

const empty: BlogInput = { title: "", slug: "", excerpt: "", content: "", coverImage: null, status: "draft" };

function slugify(text: string) {
  return text.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-").slice(0, 80).replace(/^-|-$/g, "");
}

function message(e: unknown) {
  return e instanceof Error ? e.message : "Something went wrong.";
}

function toInput(p: BlogPost): BlogInput {
  return { title: p.title, slug: p.slug, excerpt: p.excerpt, content: p.content, coverImage: p.coverImage, status: p.status };
}

function Editor({ adminKey, post, onDone }: { adminKey: string; post: BlogPost | null; onDone: () => void }) {
  const [form, setForm] = useState<BlogInput>(post ? toInput(post) : empty);
  const [slugTouched, setSlugTouched] = useState(!!post);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const initial = JSON.stringify(post ? toInput(post) : empty);
  const dirty = JSON.stringify(form) !== initial;

  const set = <K extends keyof BlogInput>(k: K, v: BlogInput[K]) => setForm((f) => ({ ...f, [k]: v }));

  function setTitle(title: string) {
    setForm((f) => ({ ...f, title, slug: slugTouched ? f.slug : slugify(title) }));
  }

  function back() {
    if (dirty && !window.confirm("Leave without saving? Your changes will be lost.")) return;
    onDone();
  }

  async function save(status?: BlogInput["status"]) {
    setBusy(true);
    setError("");
    const input = { ...form, ...(status ? { status } : {}), coverImage: form.coverImage?.trim() || null };
    try {
      if (post) await adminApi.updateBlog(adminKey, post.id, input);
      else await adminApi.createBlog(adminKey, input);
      onDone();
    } catch (e) {
      setError(message(e));
      setBusy(false);
    }
  }

  return (
    <section className="ad-card">
      <div className="ad-section-head">
        <div>
          <button className="ad-link" onClick={back} type="button">← All posts</button>
          <h2>{post ? "Edit post" : "New post"}</h2>
        </div>
        <div className="ad-row">
          <select aria-label="Status" className="ad-input ad-input-sm" onChange={(e) => set("status", e.target.value as BlogInput["status"])} value={form.status}>
            <option value="draft">Draft (hidden)</option>
            <option value="published">Published (on the site)</option>
          </select>
          <button className="ad-btn ad-btn-primary" disabled={busy || !form.title.trim()} onClick={() => save()} type="button">{busy ? "Saving…" : "Save"}</button>
        </div>
      </div>
      {error && <p className="ad-error" role="alert">{error}</p>}

      <div className="ad-grid">
        <label className="ad-field ad-span-2"><span>Title</span><input className="ad-input" maxLength={150} onChange={(e) => setTitle(e.target.value)} value={form.title} /></label>
        <label className="ad-field ad-span-2">
          <span>URL <em>/blog/…</em></span>
          <input className="ad-input" maxLength={80} onChange={(e) => { setSlugTouched(true); set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "")); }} placeholder="made from the title" value={form.slug} />
        </label>
        <label className="ad-field ad-span-2">
          <span>Summary <em>{form.excerpt.length}/300, shown on the blog list</em></span>
          <textarea className="ad-input" maxLength={300} onChange={(e) => set("excerpt", e.target.value)} rows={2} value={form.excerpt} />
        </label>
        <label className="ad-field ad-span-2">
          <span>Cover image link <em>optional, https://…</em></span>
          <input className="ad-input" maxLength={500} onChange={(e) => set("coverImage", e.target.value)} placeholder="https://example.com/image.jpg" value={form.coverImage ?? ""} />
        </label>
      </div>

      <div className="ad-editor-head">
        <span className="ad-field-title">Post</span>
        <div className="ad-tabs ad-tabs-sm" role="tablist" aria-label="Editor view">
          <button aria-selected={!preview} className={!preview ? "is-on" : undefined} onClick={() => setPreview(false)} role="tab" type="button">Write</button>
          <button aria-selected={preview} className={preview ? "is-on" : undefined} onClick={() => setPreview(true)} role="tab" type="button">Preview</button>
        </div>
      </div>
      {preview ? (
        <div className="ad-preview blog-content">{form.content.trim() ? <Markdown source={form.content} /> : <p className="ad-muted">Nothing to preview yet.</p>}</div>
      ) : (
        <textarea aria-label="Post content" className="ad-input ad-content" maxLength={50000} onChange={(e) => set("content", e.target.value)} placeholder={"Write your post here.\n\n## A heading\n\nA paragraph with **bold** text and a [link](https://example.com).\n\n- A bullet point\n- Another one"} rows={18} value={form.content} />
      )}
      <p className="ad-help">
        Formatting: <code>## Heading</code> <code>### Small heading</code> <code>**bold**</code> <code>*italic*</code> <code>- bullet</code> <code>1. numbered</code> <code>&gt; quote</code> <code>[text](https://…)</code> <code>![caption](https://image…)</code>. Leave a blank line between paragraphs.
      </p>
    </section>
  );
}

export function BlogTab({ adminKey }: { adminKey: string }) {
  const [posts, setPosts] = useState<BlogPost[] | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<BlogPost | "new" | null>(null);

  const load = useCallback(() => {
    setError("");
    adminApi.blogs(adminKey).then(setPosts).catch((e) => setError(message(e)));
  }, [adminKey]);
  useEffect(load, [load]);

  async function remove(p: BlogPost) {
    if (!window.confirm(`Delete “${p.title}”? This cannot be undone.`)) return;
    try {
      await adminApi.deleteBlog(adminKey, p.id);
      load();
    } catch (e) {
      setError(message(e));
    }
  }

  if (editing) return <Editor adminKey={adminKey} onDone={() => { setEditing(null); load(); }} post={editing === "new" ? null : editing} />;

  return (
    <section className="ad-card">
      <div className="ad-section-head">
        <div>
          <h2>Blog</h2>
          <p className="ad-muted">Published posts appear at /blog. Drafts are only visible here.</p>
        </div>
        <button className="ad-btn ad-btn-primary" onClick={() => setEditing("new")} type="button">+ New post</button>
      </div>
      {error && <p className="ad-error" role="alert">{error}</p>}
      {!posts ? <p className="ad-muted">Loading…</p> : posts.length === 0 ? <p className="ad-empty">No posts yet. Press “+ New post” to write one.</p> : (
        <div className="ad-table-wrap">
          <table className="ad-table">
            <thead><tr><th>Title</th><th>Status</th><th>Updated</th><th /></tr></thead>
            <tbody>
              {posts.map((p) => (
                <tr key={p.id}>
                  <td><strong>{p.title}</strong><small>/blog/{p.slug}</small></td>
                  <td><span className={`ad-status ${p.status === "published" ? "is-active" : "is-expired"}`}>{p.status === "published" ? "Published" : "Draft"}</span></td>
                  <td>{new Date(p.updatedAt).toLocaleString()}</td>
                  <td>
                    <div className="ad-row ad-row-end">
                      {p.status === "published" && <a className="ad-btn" href={`/blog/${p.slug}`} target="_blank">View</a>}
                      <button className="ad-btn" onClick={() => setEditing(p)} type="button">Edit</button>
                      <button className="ad-btn ad-btn-danger" onClick={() => remove(p)} type="button">Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
