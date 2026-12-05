// Server-side reads from the Express API (used by Server Components such as the blog pages).
import { connection } from "next/server";
import type { BlogPost } from "./api";

const API_URL = process.env.API_URL ?? "http://localhost:4000";

async function get<T>(path: string): Promise<T | null> {
  await connection(); // always render with fresh data, never at build time
  const res = await fetch(`${API_URL}${path}`, { cache: "no-store" });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`API ${path} failed (${res.status})`);
  return (await res.json()) as T;
}

export async function getPublishedPosts() {
  return (await get<{ posts: Omit<BlogPost, "content">[] }>("/api/blogs"))?.posts ?? [];
}

export async function getPost(slug: string) {
  return (await get<{ post: BlogPost }>(`/api/blogs/${encodeURIComponent(slug)}`))?.post ?? null;
}
