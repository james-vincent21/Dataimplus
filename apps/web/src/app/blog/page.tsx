import type { Metadata } from "next";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getPublishedPosts } from "@/lib/server-api";

export const metadata: Metadata = {
  title: "Blog — Dataimplus",
  description: "Guides, tips and news about proxies, web scraping and DataImpulse from Dataimplus.",
};

function formatDate(iso: string | null) {
  return iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "";
}

export default async function BlogPage() {
  let posts: Awaited<ReturnType<typeof getPublishedPosts>> = [];
  let failed = false;
  try {
    posts = await getPublishedPosts();
  } catch {
    failed = true;
  }

  return (
    <>
      <SiteHeader />
      <main className="blog-main">
        <section className="blog-section" aria-labelledby="blog-title">
          <div className="products-head">
            <span className="reviews-eyebrow">Blog</span>
            <h1 id="blog-title">Guides and <em>news</em></h1>
            <p>Tips on proxies, web scraping and getting the most from your traffic.</p>
          </div>
          {failed ? <p className="products-status" role="alert">Posts could not be loaded. Please try again shortly.</p>
            : posts.length === 0 ? <p className="products-status is-soon">No posts yet. Check back soon.</p>
            : (
              <div className="blog-grid">
                {posts.map((p) => (
                  <a className="blog-card" href={`/blog/${p.slug}`} key={p.id}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {p.coverImage ? <img alt="" className="blog-cover" loading="lazy" src={p.coverImage} /> : <div aria-hidden="true" className="blog-cover blog-cover-empty" />}
                    <div className="blog-card-body">
                      <time dateTime={p.publishedAt ?? undefined}>{formatDate(p.publishedAt)}</time>
                      <h2>{p.title}</h2>
                      {p.excerpt && <p>{p.excerpt}</p>}
                      <span className="blog-more">Read more →</span>
                    </div>
                  </a>
                ))}
              </div>
            )}
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
