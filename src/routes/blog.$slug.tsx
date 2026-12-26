import { createFileRoute, Link, notFound, redirect, useNavigate } from "@tanstack/react-router";
import { PageError } from "@/components/site/PageError";
import { useEffect, useState } from "react";
import { getPostBySlug, listRelated, listRecentPosts, listPopularPosts, listCategoriesWithCounts, listAllTags, getAuthor, TEAM_AUTHOR_ID, movedTo } from "@/lib/blog";
import { fetchPublishedProperties } from "@/lib/properties";
import { renderMarkdown, extractHeadings } from "@/lib/markdown";
import { SITE_URL, absoluteUrl } from "@/lib/site-url";
import heroBlog from "@/assets/hero-blog.jpg";
import { PropertyCard } from "@/components/site/PropertyCard";
import { TableOfContents } from "@/components/site/TableOfContents";
import { ReadingProgress } from "@/components/site/ReadingProgress";
import { BackToTop } from "@/components/site/BackToTop";
import { ShareBar } from "@/components/site/ShareBar";
import { BlogSidebar } from "@/components/site/BlogSidebar";
import { BlogComments } from "@/components/site/BlogComments";
import { BlogPostSkeleton } from "@/components/site/BlogPostSkeleton";
import { Calendar, Clock, ArrowLeft, User, Building2, Phone, ListPlus, Search, FileQuestion } from "lucide-react";

export const Route = createFileRoute("/blog/$slug")({
  loader: async ({ params }) => {
    const post = await getPostBySlug(params.slug);
    if (!post) {
      // A live article always wins; only a missing one is sent on.
      const target = movedTo(params.slug);
      if (target) throw redirect({ to: "/blog/$slug", params: { slug: target }, statusCode: 301 });
      if (target === "") throw redirect({ to: "/blog", statusCode: 301 });
      throw notFound();
    }
    const [related, recent, popular, categories, tags, author, allProps] = await Promise.all([
      listRelated(post, 4),
      listRecentPosts(6, post.id),
      listPopularPosts(6),
      listCategoriesWithCounts(),
      listAllTags(),
      getAuthor(post.author_id),
      fetchPublishedProperties().catch(() => []),
    ]);
    const tagSet = new Set(post.tags.map((t) => t.toLowerCase()));
    const hay = (post.title + " " + (post.excerpt ?? "")).toLowerCase();
    const relatedProps = allProps
      .filter((p) => {
        const t = p.town?.toLowerCase() ?? "";
        const ty = p.type?.toLowerCase() ?? "";
        return tagSet.has(t) || tagSet.has(ty) || hay.includes(t) || hay.includes(ty);
      })
      .slice(0, 3);
    const featuredProps = allProps.filter((p) => p.featured).slice(0, 4);
    return { post, related, recent, popular, categories, tags, author, relatedProps, featuredProps };
  },
  head: ({ loaderData }) => {
    if (!loaderData) return { meta: [{ title: "Post not found" }, { name: "robots", content: "noindex" }] };
    const { post } = loaderData;
    const title = post.seo_title || `${post.title} — Foxwood Properties`;
    const desc = post.seo_description || post.excerpt || "Read the latest from Foxwood Properties.";
    const image = absoluteUrl(post.cover_image || heroBlog);
    const url = `${SITE_URL}/blog/${post.slug}`;
    return {
      meta: [
        { title },
        { name: "description", content: desc },
        { property: "og:title", content: title },
        { property: "og:description", content: desc },
        { property: "og:type", content: "article" },
        { property: "og:url", content: url },
        { property: "og:image", content: image },
        { property: "og:image:alt", content: post.cover_alt || post.title },
        { property: "article:published_time", content: post.published_at ?? "" },
        { property: "article:section", content: post.category },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: desc },
        { name: "twitter:image", content: image },
      ],
      links: [{ rel: "canonical", href: url }],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Article",
            headline: post.title,
            description: desc,
            image: [image],
            datePublished: post.published_at,
            dateModified: post.updated_at,
            author: { "@type": "Organization", name: "Foxwood Properties" },
            publisher: {
              "@type": "Organization",
              name: "Foxwood Properties",
              logo: { "@type": "ImageObject", url: `${SITE_URL}/logo-round-512.png` },
            },
            mainEntityOfPage: url,
            articleSection: post.category,
            keywords: post.tags.join(", "),
          }),
        },
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
              { "@type": "ListItem", position: 2, name: "Blog", item: `${SITE_URL}/blog` },
              { "@type": "ListItem", position: 3, name: post.title, item: url },
            ],
          }),
        },
      ],
    };
  },
  errorComponent: ({ error }) => <PageError error={error} />,
  pendingComponent: BlogPostSkeleton,
  pendingMs: 200,
  pendingMinMs: 400,
  notFoundComponent: BlogNotFound,
  component: PostPage,
});

function BlogNotFound() {
  const params = Route.useParams();
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [popular, setPopular] = useState<import("@/lib/blog").BlogPost[]>([]);
  useEffect(() => {
    let cancelled = false;
    listPopularPosts(5).then((p) => { if (!cancelled) setPopular(p); }).catch(() => {});
    return () => { cancelled = true; };
  }, []);
  const onSearch = (e: React.FormEvent) => {
    e.preventDefault();
    // Blog index has no search state; navigate there and let the user browse.
    nav({ to: "/blog" });
  };
  return (
    <div className="container-page py-16 md:py-24 max-w-2xl">
      <div className="text-center">
        <div className="mx-auto mb-6 grid h-16 w-16 place-items-center rounded-full bg-primary-soft text-primary">
          <FileQuestion className="h-8 w-8" />
        </div>
        <p className="text-sm font-semibold text-secondary uppercase tracking-wider">404 — Blog Not Found</p>
        <h1 className="mt-2 text-3xl md:text-4xl font-black">We couldn't find that article</h1>
        <p className="mt-3 text-muted-foreground">
          The post <span className="font-mono text-foreground">/blog/{params.slug}</span> may have been moved, renamed, or unpublished.
        </p>

        <form onSubmit={onSearch} className="mt-8 flex gap-2" role="search" aria-label="Search the blog">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search articles…"
              className="w-full rounded-full border border-border bg-field pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              aria-label="Search articles"
            />
          </div>
          <button type="submit" className="btn-primary btn-primary-hover rounded-full px-5">Search</button>
        </form>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link to="/blog" className="btn-primary btn-primary-hover inline-flex"><ArrowLeft className="h-4 w-4" /> Back to Blog</Link>
          <Link to="/" className="btn-ghost inline-flex">Go home</Link>
        </div>
      </div>

      {popular.length > 0 && (
        <section className="mt-12 text-left" aria-labelledby="popular-heading">
          <h2 id="popular-heading" className="text-lg font-bold">Popular articles</h2>
          <ul className="mt-4 divide-y divide-border rounded-2xl border border-border bg-card">
            {popular.map((p) => (
              <li key={p.id}>
                <Link
                  to="/blog/$slug"
                  params={{ slug: p.slug }}
                  className="flex items-center gap-3 p-4 hover:bg-muted/50 transition"
                >
                  {p.cover_image ? (
                    <img src={p.cover_image} alt="" loading="lazy" className="h-14 w-14 shrink-0 rounded-lg object-cover" />
                  ) : (
                    <div className="h-14 w-14 shrink-0 rounded-lg bg-gradient-to-br from-primary/20 to-secondary/20" />
                  )}
                  <div className="min-w-0">
                    <div className="text-xs text-muted-foreground capitalize">{p.category.replace("-", " ")} · {p.reading_minutes} min</div>
                    <div className="font-semibold leading-snug truncate">{p.title}</div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function PostPage() {
  const { post, related, recent, popular, categories, tags, author, relatedProps, featuredProps } = Route.useLoaderData();
  const html = renderMarkdown(post.content);
  const headings = extractHeadings(post.content);
  const date = post.published_at ? new Date(post.published_at).toLocaleDateString("en-KE", { year: "numeric", month: "long", day: "numeric" }) : "";
  const cover = post.cover_image || heroBlog;
  const url = `${SITE_URL}/blog/${post.slug}`;

  return (
    <>
      <ReadingProgress />
      <div className="container-page pt-6">
        <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li><Link to="/" className="hover:text-primary">Home</Link></li>
            <li>/</li>
            <li><Link to="/blog" className="hover:text-primary">Blog</Link></li>
            <li>/</li>
            <li className="text-foreground truncate max-w-[220px]">{post.title}</li>
          </ol>
        </nav>
      </div>

      <header className="container-page pt-6 pb-8">
        <Link to="/blog/category/$category" params={{ category: post.category }} className="inline-block rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold uppercase tracking-wider text-primary">
          {post.category.replace(/-/g, " ")}
        </Link>
        <h1 className="mt-4 max-w-4xl text-3xl font-extrabold leading-tight tracking-tight text-primary sm:text-4xl md:text-5xl">{post.title}</h1>
        {post.excerpt && <p className="mt-4 max-w-3xl text-base text-muted-foreground md:text-lg">{post.excerpt}</p>}
        <div className="mt-4 flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
          {author && (
            <Link to="/blog/author/$id" params={{ id: author.id }} className="flex items-center gap-1.5 hover:underline">
              <User className="h-4 w-4" />{author.full_name}
            </Link>
          )}
          {date && <span className="flex items-center gap-1.5"><Calendar className="h-4 w-4" />{date}</span>}
          <span className="flex items-center gap-1.5"><Clock className="h-4 w-4" />{post.reading_minutes} min read</span>
        </div>
        <img src={cover} alt={post.cover_image ? post.cover_alt || post.title : ""} width={1600} height={700} fetchPriority="high" decoding="async"
          className="mt-6 aspect-[16/9] w-full rounded-2xl object-cover md:aspect-[21/9]" />
      </header>

      <div className="container-page pb-20 grid gap-10 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* Main */}
        <main className="min-w-0">
          <div className="mb-6 flex items-center justify-between gap-3 flex-wrap">
            <ShareBar url={url} title={post.title} />
          </div>

          {headings.length > 1 && (
            <div className="lg:hidden mb-6">
              <TableOfContents items={headings} />
            </div>
          )}

          <article className="blog-article max-w-none" dangerouslySetInnerHTML={{ __html: html }} />

          {post.tags.length > 0 && (
            <div className="mt-10 flex flex-wrap gap-2">
              {post.tags.map((t: string) => (
                <span key={t} className="rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">#{t}</span>
              ))}
            </div>
          )}

          <div className="mt-8 border-t border-border pt-6">
            <ShareBar url={url} title={post.title} />
          </div>

          {/* Author box */}
          {author && (
            <section aria-labelledby="author-heading" className="mt-10 rounded-2xl border border-border bg-card p-6">
              <h2 id="author-heading" className="sr-only">About the author</h2>
              <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-4 items-start">
                {author.avatar_url ? (
                  <img src={author.avatar_url} alt="" className="h-16 w-16 shrink-0 rounded-full object-cover" />
                ) : (
                  <div className="h-16 w-16 shrink-0 rounded-full bg-primary-soft grid place-items-center text-primary font-bold text-xl">
                    {(author.full_name ?? "F").slice(0, 1)}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-xs uppercase tracking-wider text-muted-foreground">Written by</div>
                  <div className="text-lg font-bold">{author.full_name ?? "Foxwood Team"}</div>
                  {author.company_name && <div className="text-sm text-muted-foreground">{author.company_name}</div>}
                  {author.bio && <p className="mt-2 text-sm text-foreground/90">{author.bio}</p>}
                  <div className="mt-3 flex flex-wrap gap-4">
                    <Link to="/blog/author/$id" params={{ id: author.id }} className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
                      All articles by this author →
                    </Link>
                    {author.id !== TEAM_AUTHOR_ID && (
                    <Link to="/agents/$id" params={{ id: author.id }} className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
                      View listings →
                    </Link>
                    )}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Property CTA */}
          <section className="mt-10 rounded-2xl bg-gradient-to-br from-primary to-secondary p-8 text-primary-foreground shadow-glow">
            <h2 className="text-2xl font-black">Looking for Land, Houses, Apartments or Commercial Property?</h2>
            <p className="mt-2 text-primary-foreground/90 max-w-2xl">
              Discover verified listings across Kenya and connect directly with owners and agents.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link to="/properties" className="inline-flex items-center gap-2 rounded-full bg-white text-primary font-semibold px-4 py-2 hover:bg-white/90">
                <Building2 className="h-4 w-4" /> Browse Properties
              </Link>
              <Link to="/contact" className="inline-flex items-center gap-2 rounded-full bg-white/15 ring-1 ring-white/40 px-4 py-2 font-semibold hover:bg-white/25">
                <Phone className="h-4 w-4" /> Contact Us
              </Link>
              <Link to="/services/list" className="inline-flex items-center gap-2 rounded-full bg-secondary text-secondary-foreground px-4 py-2 font-semibold hover:opacity-90">
                <ListPlus className="h-4 w-4" /> List Your Property
              </Link>
            </div>
          </section>

          {/* Related properties */}
          {relatedProps.length > 0 && (
            <section className="mt-12" aria-labelledby="related-props">
              <h2 id="related-props" className="text-2xl font-bold">Related properties</h2>
              <p className="text-sm text-muted-foreground mt-1">Handpicked listings connected to this article.</p>
              <div className="mt-5 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {relatedProps.map((p: import("@/lib/mock-data").Property) => <PropertyCard key={p.id} p={p} />)}
              </div>
            </section>
          )}

          {/* Related articles */}
          {related.length > 0 && (
            <section className="mt-12" aria-labelledby="related-posts">
              <h2 id="related-posts" className="text-2xl font-bold">Related articles</h2>
              <div className="mt-5 grid gap-6 sm:grid-cols-2">
                {related.map((r: import("@/lib/blog").BlogPost) => (
                  <Link key={r.id} to="/blog/$slug" params={{ slug: r.slug }}
                    className="group rounded-2xl overflow-hidden border border-border bg-card shadow-soft hover:shadow-glow transition">
                    {r.cover_image ? (
                      <img src={r.cover_image} alt="" loading="lazy" className="aspect-[16/9] w-full object-cover group-hover:scale-105 transition" />
                    ) : (
                      <div className="aspect-[16/9] w-full bg-gradient-to-br from-primary/20 to-secondary/20" />
                    )}
                    <div className="p-4">
                      <div className="text-xs text-muted-foreground capitalize">{r.category.replace("-", " ")} · {r.reading_minutes} min</div>
                      <h3 className="mt-1 font-bold leading-snug group-hover:text-primary">{r.title}</h3>
                      {r.excerpt && <p className="mt-2 text-sm text-muted-foreground line-clamp-2">{r.excerpt}</p>}
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Comments */}
          <BlogComments postId={post.id} />

          <div className="mt-10">
            <Link to="/blog" className="btn-ghost inline-flex"><ArrowLeft className="h-4 w-4" /> All posts</Link>
          </div>
        </main>

        {/* Sidebar */}
        <div className="min-w-0">
          {headings.length > 1 && (
            <div className="hidden lg:block mb-6">
              <TableOfContents items={headings} />
            </div>
          )}
          <BlogSidebar
            currentPost={post}
            categories={categories}
            popularPosts={popular}
            recentPosts={recent}
            featuredProperties={featuredProps}
            tags={tags}
          />
        </div>
      </div>

      <BackToTop />
    </>
  );
}
