import { createFileRoute } from "@tanstack/react-router";
import { BlogForm } from "@/components/blog/BlogForm";
import { SupportBanner } from "@/components/site/SupportBanner";
import { useRoles } from "@/hooks/use-role";

export const Route = createFileRoute("/_authenticated/dashboard/blog/new")({
  component: NewBlogPost,
  head: () => ({ meta: [{ title: "Write a blog — Foxwood Properties" }, { name: "robots", content: "noindex" }] }),
});

function NewBlogPost() {
  const { isAdmin, loading } = useRoles();
  if (loading) return <div className="text-sm text-muted-foreground">Loading…</div>;
  return (
    <>
      {!isAdmin && (
        <div className="mb-4">
          <SupportBanner context="blog" whatsappMessage="Hello Foxwood Properties, I need help submitting a blog post." />
        </div>
      )}
      <BlogForm post={null} isAdmin={isAdmin} />
    </>
  );
}
