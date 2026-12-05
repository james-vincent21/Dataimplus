import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Markdown } from "@/lib/markdown";
import { getPost } from "@/lib/server-api";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = await getPost((await params).slug).catch(() => null);
  if (!post) return { title: "Post not found — Dataimplus" };
  return {
    title: `${post.title} — Dataimplus`,
    description: post.excerpt || undefined,
    openGraph: { title: post.title, description: post.excerpt || undefined, images: post.coverImage ? [post.coverImage] : undefined, type: "article" },
  };
}

export default async function BlogPostPage({ params }: Props) {
  const post = await getPost((await params).slug);
  if (!post) notFound();

  return (
    <>
      <SiteHeader />
      <main className="blog-main">
        <article className="blog-post">
          <a className="blog-back" href="/blog">← All posts</a>
          <time dateTime={post.publishedAt ?? undefined}>
            {post.publishedAt && new Date(post.publishedAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}
          </time>
          <h1>{post.title}</h1>
          {post.excerpt && <p className="blog-lead">{post.excerpt}</p>}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {post.coverImage && <img alt="" className="blog-post-cover" src={post.coverImage} />}
          <div className="blog-content"><Markdown source={post.content} /></div>
        </article>
      </main>
      <SiteFooter />
    </>
  );
}
