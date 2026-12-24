import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import blogPlaceholder from "@/assets/blog-placeholder.jpg";
import { isFeaturedPost, listPublishedPosts } from "@/lib/blog";

/** Three articles on the home page. Sponsored and featured ones come first. */
export function HomeBlog() {
  const { data: posts } = useQuery({ queryKey: ["home-blog"], queryFn: () => listPublishedPosts(3), staleTime: 5 * 60_000 });
  if (!posts?.length) return null;
  return (
    <section className="container-page pb-16 md:pb-20">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black md:text-3xl">From our blog</h2>
          <p className="mt-1 text-muted-foreground">Guides and news on property in Kenya.</p>
        </div>
        <Link to="/blog" className="btn-ghost">All articles <ArrowRight className="h-4 w-4" /></Link>
      </div>
      <div className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {posts.map((p) => (
          <Link key={p.id} to="/blog/$slug" params={{ slug: p.slug }}
            className="group overflow-hidden rounded-2xl border border-border bg-card shadow-soft">
            <div className="relative aspect-[16/9] overflow-hidden bg-muted">
              <img src={p.cover_image || blogPlaceholder} alt="" loading="lazy" className="h-full w-full object-cover transition group-hover:scale-105" />
              {(p.is_sponsored || isFeaturedPost(p)) && (
                <span className="absolute left-3 top-3 rounded-full bg-secondary px-2.5 py-1 text-[11px] font-bold uppercase text-secondary-foreground">
                  {p.is_sponsored ? "Sponsored" : "Featured"}
                </span>
              )}
            </div>
            <div className="p-5">
              <h3 className="line-clamp-2 text-lg font-bold leading-snug group-hover:text-primary">{p.title}</h3>
              {p.excerpt && <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{p.excerpt}</p>}
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
