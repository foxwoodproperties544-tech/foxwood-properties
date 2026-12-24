import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Flag, Loader2 } from "lucide-react";
import { useRoles } from "@/hooks/use-role";
import { adminListBlogComments, adminModerateBlogComment, adminReplyBlogComment } from "@/lib/blog-comments.functions";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/_authenticated/admin/comments")({
  component: BlogCommentsAdmin,
  head: () => ({ meta: [{ title: "Blog comments — Admin" }, { name: "robots", content: "noindex" }] }),
});

type Comment = Awaited<ReturnType<typeof adminListBlogComments>>[number];
const TABS = [
  { key: "pending", label: "Waiting", empty: "No comments are waiting for you." },
  { key: "reported", label: "Reported", empty: "No comments have been reported." },
  { key: "approved", label: "On the blog", empty: "No comments are on the blog yet." },
  { key: "rejected", label: "Hidden", empty: "No hidden comments." },
] as const;
type Tab = (typeof TABS)[number]["key"];
const inTab = (c: Comment, t: Tab) => (t === "reported" ? c.report_count > 0 && c.status === "approved" : c.status === t);

function BlogCommentsAdmin() {
  const { isAdmin, loading } = useRoles();
  const qc = useQueryClient();
  const list = useServerFn(adminListBlogComments);
  const moderate = useServerFn(adminModerateBlogComment);
  const reply = useServerFn(adminReplyBlogComment);
  const [tab, setTab] = useState<Tab>("pending");
  const [busy, setBusy] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [toDelete, setToDelete] = useState<Comment | null>(null);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["admin-blog-comments"], enabled: isAdmin, queryFn: () => list(), refetchInterval: 60_000,
  });

  if (loading) return <div className="text-sm text-muted-foreground">Loading…</div>;
  if (!isAdmin) return <div>Admins only.</div>;
  const all = data ?? [];
  const rows = all.filter((c) => inTab(c, tab));

  async function run(id: string, job: () => Promise<unknown>, done: string) {
    setBusy(id);
    try {
      await job();
      await refetch();
      qc.invalidateQueries({ queryKey: ["notif-unread"] });
      toast.success(done);
      return true;
    } catch (e: any) {
      toast.error(e?.message ?? "That did not work. Please try again.");
      return false;
    } finally { setBusy(null); }
  }
  const act = (c: Comment, action: "approve" | "hide" | "delete" | "keep", done: string) =>
    run(c.id, () => moderate({ data: { id: c.id, action } }), done);
  async function sendReply(c: Comment) {
    if (text.trim().length < 2) return void toast.error("Write your reply first");
    if (await run(c.id, () => reply({ data: { id: c.id, body: text.trim() } }), "Your reply is on the blog")) { setReplyTo(null); setText(""); }
  }

  return (
    <>
      <h1 className="text-2xl font-bold">Blog comments</h1>
      <p className="mt-1 text-sm text-muted-foreground">Readers' comments stay hidden until you approve them.</p>

      <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Show comments">
        {TABS.map((t) => (
          <button key={t.key} type="button" aria-pressed={tab === t.key} onClick={() => { setTab(t.key); setReplyTo(null); }}
            className={`rounded-full border px-4 py-2 text-sm font-semibold ${tab === t.key ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:bg-muted"}`}>
            {t.label} ({all.filter((c) => inTab(c, t.key)).length})
          </button>
        ))}
      </div>

      <div className="mt-5 space-y-3">
        {isLoading ? <p className="text-sm text-muted-foreground">Loading…</p>
          : error ? <p className="text-sm text-destructive">The comments could not be loaded. Please refresh the page.</p>
          : !rows.length ? <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">{TABS.find((t) => t.key === tab)!.empty}</p>
          : rows.map((c) => {
            const answered = c.parent_id ? all.find((p) => p.id === c.parent_id) : null;
            const working = busy === c.id;
            return (
              <article key={c.id} className="rounded-xl border border-border bg-card p-4">
                <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
                  <span className="font-semibold">{c.author_name}</span>
                  <span className="text-xs text-muted-foreground">{new Date(c.created_at).toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" })}</span>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  On {c.blog_posts?.status === "published"
                    ? <a href={`/blog/${c.blog_posts.slug}#comments`} target="_blank" rel="noreferrer" className="text-primary underline">{c.blog_posts.title}</a>
                    : c.blog_posts?.title ?? "a deleted article"}
                </p>
                {answered && <p className="mt-2 line-clamp-2 border-l-2 border-border pl-3 text-xs text-muted-foreground">Reply to {answered.author_name}: {answered.body}</p>}
                <p className="mt-3 whitespace-pre-wrap break-words text-sm">{c.body}</p>
                {c.report_count > 0 && (
                  <p className="mt-3 flex items-start gap-2 rounded-lg bg-destructive/10 p-2.5 text-xs text-destructive">
                    <Flag className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Reported: {c.blog_comment_reports.map((r) => r.reason).filter(Boolean).join("; ") || "no reason given"}
                  </p>
                )}
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {c.status !== "approved" && (
                    <button type="button" disabled={!!busy} onClick={() => act(c, "approve", "The comment is on the blog")} className="btn-primary btn-primary-hover inline-flex items-center gap-2 text-sm">
                      {working && <Loader2 className="h-4 w-4 animate-spin" />} Approve
                    </button>
                  )}
                  {tab === "reported" && (
                    <button type="button" disabled={!!busy} onClick={() => act(c, "keep", "The report is cleared")} className="btn-primary btn-primary-hover text-sm">Keep on the blog</button>
                  )}
                  <button type="button" disabled={!!busy} onClick={() => { setReplyTo(replyTo === c.id ? null : c.id); setText(""); }} className="btn-ghost text-sm">
                    {c.status === "approved" ? "Reply" : "Approve and reply"}
                  </button>
                  {c.status !== "rejected" && <button type="button" disabled={!!busy} onClick={() => act(c, "hide", "The comment is hidden")} className="btn-ghost text-sm">Hide</button>}
                  <button type="button" disabled={!!busy} onClick={() => setToDelete(c)} className="px-3 py-2 text-sm font-semibold text-red-700 underline">Delete</button>
                </div>
                {replyTo === c.id && (
                  <div className="mt-4">
                    <label className="text-sm font-semibold" htmlFor={`reply-${c.id}`}>Your reply, shown as Foxwood Team</label>
                    <textarea id={`reply-${c.id}`} autoFocus value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={4000}
                      className="mt-1 w-full rounded-lg border border-border bg-field px-3 py-2.5 text-base" />
                    <button type="button" disabled={!!busy} onClick={() => sendReply(c)} className="mt-2 btn-primary btn-primary-hover text-sm">Post reply</button>
                  </div>
                )}
              </article>
            );
          })}
      </div>

      <AlertDialog open={!!toDelete} onOpenChange={(open) => { if (!open) setToDelete(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this comment?</AlertDialogTitle>
            <AlertDialogDescription>
              The comment by {toDelete?.author_name} and any replies to it will be deleted for good. This cannot be undone. To only take it off the blog, press Hide instead.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction className="bg-red-700 text-white hover:bg-red-800" onClick={() => { void act(toDelete!, "delete", "Comment deleted"); }}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
