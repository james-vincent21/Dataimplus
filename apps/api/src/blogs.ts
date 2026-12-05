// Blog posts, stored in data/blogs.json and managed from the admin panel.
import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { Router, type RequestHandler } from "express";
import { config } from "./config.js";
import { mongoStore } from "./db.js";

export type BlogPost = {
  id: string;
  slug: string; // URL: /blog/<slug>
  title: string;
  excerpt: string;
  content: string; // simple Markdown: ## headings, - lists, **bold**, [links](https://…)
  coverImage: string | null; // https image URL
  status: "draft" | "published";
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
};

const file = resolve(config.blogsFile);
const store = mongoStore<BlogPost>("blogs", config.blogsFile);
let posts: BlogPost[] = store.enabled ? [] : load();

// Called once at startup, before the server takes requests.
export async function loadBlogs() {
  const list = await store.load();
  if (list) posts = list;
}

function load(): BlogPost[] {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as BlogPost[];
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") console.error(`Could not read ${file}:`, err);
    return [];
  }
}

function persist() {
  if (store.enabled) return store.save(posts);
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(posts, null, 2));
  renameSync(tmp, file);
}

export function slugify(text: string) {
  return text.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-").slice(0, 80).replace(/^-|-$/g, "");
}

type Input = Pick<BlogPost, "title" | "slug" | "excerpt" | "content" | "coverImage" | "status">;

// Returns clean input or an error message.
function validate(body: unknown, exceptId?: string): Input | string {
  const b = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  const title = typeof b.title === "string" ? b.title.trim() : "";
  if (title.length < 1 || title.length > 150) return "Title is required (max 150 characters).";

  const slug = typeof b.slug === "string" && b.slug.trim() ? b.slug.trim() : slugify(title) || `post-${randomBytes(3).toString("hex")}`;
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return "URL slug must be 1–80 lowercase letters, numbers or dashes.";
  if (posts.some((p) => p.slug === slug && p.id !== exceptId)) return `Another post already uses the URL "${slug}".`;

  const excerpt = typeof b.excerpt === "string" ? b.excerpt.trim() : "";
  if (excerpt.length > 300) return "Summary is too long (max 300 characters).";

  const content = typeof b.content === "string" ? b.content : "";
  if (content.length > 50000) return "Post is too long (max 50,000 characters).";

  let coverImage: string | null = null;
  if (typeof b.coverImage === "string" && b.coverImage.trim()) {
    coverImage = b.coverImage.trim();
    if (coverImage.length > 500 || !/^https:\/\/[^\s"'<>]+$/i.test(coverImage)) return "Cover image must be an https:// link to an image.";
  }

  const status = b.status === "published" ? "published" : "draft";
  return { title, slug, excerpt, content, coverImage, status };
}

const summary = ({ content: _content, ...rest }: BlogPost) => rest;
const newestFirst = (a: BlogPost, b: BlogPost) => (b.publishedAt ?? b.createdAt).localeCompare(a.publishedAt ?? a.createdAt);

export function blogRouter(requireAdmin: RequestHandler) {
  const r = Router();

  // ----- Public: published posts only -----
  r.get("/api/blogs", (_req, res) => {
    res.json({ posts: posts.filter((p) => p.status === "published").sort(newestFirst).map(summary) });
  });

  r.get("/api/blogs/:slug", (req, res) => {
    const post = posts.find((p) => p.slug === req.params.slug && p.status === "published");
    if (!post) return void res.status(404).json({ error: "Post not found." });
    res.json({ post });
  });

  // ----- Admin -----
  r.get("/api/admin/blogs", requireAdmin, (_req, res) => {
    res.json({ posts: [...posts].sort(newestFirst) });
  });

  r.post("/api/admin/blogs", requireAdmin, (req, res) => {
    const input = validate(req.body);
    if (typeof input === "string") return void res.status(400).json({ error: input });
    const now = new Date().toISOString();
    const post: BlogPost = { id: `post_${randomBytes(6).toString("hex")}`, ...input, createdAt: now, updatedAt: now, publishedAt: input.status === "published" ? now : null };
    posts.push(post);
    persist();
    res.status(201).json({ post });
  });

  r.put("/api/admin/blogs/:id", requireAdmin, (req, res) => {
    const post = posts.find((p) => p.id === req.params.id);
    if (!post) return void res.status(404).json({ error: "Post not found." });
    const input = validate(req.body, post.id);
    if (typeof input === "string") return void res.status(400).json({ error: input });
    const now = new Date().toISOString();
    Object.assign(post, input, {
      updatedAt: now,
      // First time it goes live sets the publish date; unpublishing keeps it for later.
      publishedAt: input.status === "published" ? post.publishedAt ?? now : post.publishedAt,
    });
    persist();
    res.json({ post });
  });

  r.delete("/api/admin/blogs/:id", requireAdmin, (req, res) => {
    const before = posts.length;
    posts = posts.filter((p) => p.id !== req.params.id);
    if (posts.length === before) return void res.status(404).json({ error: "Post not found." });
    persist();
    res.json({ ok: true });
  });

  return r;
}
