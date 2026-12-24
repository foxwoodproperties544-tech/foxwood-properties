import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Loader2, PlusCircle, Star } from "lucide-react";
import { adminDeleteBlogPost, adminListAllBlogPosts, adminSetBlogFeatured, adminSetBlogStatus } from "@/lib/blog-submission.functions";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type Post = Awaited<ReturnType<typeof adminListAllBlogPosts>>[number];
const nice = (s: string) => (s.charAt(0).toUpperCase() + s.slice(1)).replace(/[_-]/g, " ");
const FILTERS = [["all", "All"], ["published", "Published"], ["draft", "Draft"]] as const;

/** Every blog post on the website, for admins: change status, edit, view or delete. */
export function AdminBlogTable() {
  const qc = useQueryClient();
  const list = useServerFn(adminListAllBlogPosts);
  const setStatus = useServerFn(adminSetBlogStatus);
  const feature = useServerFn(adminSetBlogFeatured);
  const del = useServerFn(adminDeleteBlogPost);
  const [filter, setFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<Post | null>(null);
  const { data: posts, isLoading, error, refetch } = useQuery({ queryKey: ["admin-all-blog-posts"], queryFn: () => list() });

  const all = posts ?? [];
  const others = [...new Set(all.map((p) => p.status))].filter((s) => s !== "published" && s !== "draft");
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = all.filter((p) => (filter === "all" || p.status === filter)
    && words.every((w) => `${p.title} ${p.category}`.toLowerCase().includes(w)));

  async function run(id: string, job: () => Promise<unknown>, done: string) {
    setBusy(id);
    try {
      await job();
      await refetch();
      setPicked(({ [id]: _gone, ...rest }) => rest);
      qc.invalidateQueries({ queryKey: ["my-blog-posts"] });
      toast.success(done);
    } catch (e: any) {
      toast.error(e?.message ?? "That did not work. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Blog</h1>
        <Link to="/dashboard/blog/new" className="btn-primary btn-primary-hover inline-flex items-center gap-2">
          <PlusCircle className="h-4 w-4" /> Write a blog
        </Link>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Show posts">
          {[...FILTERS, ...others.map((s) => [s, nice(s)] as const)].map(([key, name]) => (
            <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}
              className={`rounded-full border px-4 py-2 text-sm font-semibold ${filter === key ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:bg-muted"}`}>
              {name} ({key === "all" ? all.length : all.filter((p) => p.status === key).length})
            </button>
          ))}
        </div>
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search" aria-label="Search posts"
          className="w-full rounded-lg border border-border bg-field px-3 py-2.5 text-base sm:w-64" />
      </div>

      <div className="mt-5 overflow-hidden rounded-xl border border-border bg-card">
        <div className="hidden grid-cols-[minmax(0,1fr)_220px_250px] gap-4 bg-primary-soft px-4 py-3 text-sm font-bold md:grid">
          <span>Blog</span><span>Status</span><span>Actions</span>
        </div>
        {isLoading ? <p className="p-6 text-sm text-muted-foreground">Loading…</p>
          : error ? <p className="p-6 text-sm text-destructive">The posts could not be loaded. Please refresh the page.</p>
          : !shown.length ? <p className="p-6 text-sm text-muted-foreground">No posts found.</p>
          : (
            <ul className="divide-y divide-border">
              {shown.map((p) => {
                const value = picked[p.id] ?? p.status;
                const expired = p.status === "published" && p.expires_at && new Date(p.expires_at) < new Date();
                return (
                  <li key={p.id} className="grid gap-3 px-4 py-4 md:grid-cols-[minmax(0,1fr)_220px_250px] md:items-center md:gap-4">
                    <div className="min-w-0">
                      <div className="font-semibold">{p.title}</div>
                      {(p.is_featured || p.is_sponsored || p.blog_packages?.is_featured) && (
                        <span className="mt-1 mr-2 inline-flex items-center gap-1 rounded-full bg-secondary/10 px-2 py-0.5 text-[11px] font-semibold text-secondary">
                          <Star className="h-3 w-3 fill-current" /> {p.is_sponsored ? "Sponsored (paid)" : p.is_featured ? "Featured" : "Featured (paid)"}
                        </span>
                      )}
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        {nice(p.category)} · {p.published_at
                          ? new Date(p.published_at).toLocaleDateString("en-KE", { day: "numeric", month: "long", year: "numeric" })
                          : "Not published yet"}{expired ? " · Package ended, hidden from visitors" : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <select value={value} disabled={busy === p.id} aria-label={`Status of ${p.title}`}
                        onChange={(e) => setPicked({ ...picked, [p.id]: e.target.value })}
                        className="min-w-0 flex-1 rounded-lg border border-border bg-field px-3 py-2 text-sm md:max-w-[160px]">
                        {p.status !== "published" && p.status !== "draft" && <option value={p.status}>{nice(p.status)}</option>}
                        <option value="published">Published</option>
                        <option value="draft">Draft</option>
                      </select>
                      <button type="button" disabled={value === p.status || !!busy}
                        onClick={() => run(p.id, () => setStatus({ data: { id: p.id, status: value as "published" | "draft" } }),
                          value === "published" ? "The post is now live" : "The post is now hidden")}
                        className="text-sm font-semibold text-primary underline disabled:text-muted-foreground disabled:no-underline disabled:opacity-60">
                        {busy === p.id ? <Loader2 className="h-4 w-4 animate-spin" /> : "Set"}
                      </button>
                    </div>
                    <div className="flex items-center gap-4 text-sm font-semibold">
                      <Link to="/dashboard/blog/$id/edit" params={{ id: p.id }} className="text-primary underline">Edit</Link>
                      {p.status === "published" && !expired && (
                        <a href={`/blog/${p.slug}`} target="_blank" rel="noreferrer" className="text-primary underline">View</a>
                      )}
                      <button type="button" disabled={!!busy} className="text-primary underline"
                        onClick={() => run(p.id, () => feature({ data: { id: p.id, featured: !p.is_featured } }),
                          p.is_featured ? "No longer featured" : p.status === "published" ? "The post is now featured" : "It will be featured once it is published")}>
                        {p.is_featured ? "Unfeature" : "Feature"}
                      </button>
                      <button type="button" disabled={!!busy} onClick={() => setToDelete(p)} className="text-red-700 underline">Delete</button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
      </div>

      <AlertDialog open={!!toDelete} onOpenChange={(open) => { if (!open) setToDelete(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this post?</AlertDialogTitle>
            <AlertDialogDescription>
              “{toDelete?.title}” and its comments will be deleted for good. This cannot be undone.
              {toDelete?.package_id ? " A customer chose a package for this post, and that record will be deleted too." : ""}
              {toDelete?.status === "published" ? " To only hide it from visitors, set its status to Draft instead." : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction className="bg-red-700 text-white hover:bg-red-800"
              onClick={() => { const p = toDelete!; void run(p.id, () => del({ data: { id: p.id } }), "Post deleted"); }}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
