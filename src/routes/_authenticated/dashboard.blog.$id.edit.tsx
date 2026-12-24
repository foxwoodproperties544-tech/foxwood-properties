import { createFileRoute, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getMyBlogPost } from "@/lib/blog-submission.functions";
import { BlogForm } from "@/components/blog/BlogForm";
import { useRoles } from "@/hooks/use-role";

export const Route = createFileRoute("/_authenticated/dashboard/blog/$id/edit")({
  component: EditBlogPost,
  head: () => ({ meta: [{ title: "Edit blog post — Foxwood Properties" }, { name: "robots", content: "noindex" }] }),
});

function EditBlogPost() {
  const { id } = useParams({ from: "/_authenticated/dashboard/blog/$id/edit" });
  const { isAdmin, loading } = useRoles();
  const load = useServerFn(getMyBlogPost);
  // Always start from the saved copy, never an older one kept in memory.
  const { data: post, isFetching, error } = useQuery({
    queryKey: ["my-blog-post-edit", id],
    queryFn: () => load({ data: { id } }),
    gcTime: 0, staleTime: Infinity, refetchOnWindowFocus: false,
  });
  if (error) return <div className="text-sm text-destructive">This post could not be opened. Please refresh the page.</div>;
  if (loading || isFetching || !post) return <div className="text-sm text-muted-foreground">Loading…</div>;
  return <BlogForm key={id} post={post} isAdmin={isAdmin} />;
}
