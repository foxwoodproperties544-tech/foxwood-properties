import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Clock, ExternalLink, FileText, Loader2, Save, Send } from "lucide-react";
import { adminSaveBlogPost, saveBlogDraft } from "@/lib/blog-submission.functions";
import { blogSlug, readingMinutes } from "@/lib/blog-seo";
import { BlogEditor, type BlogValue } from "@/components/blog/BlogEditor";

const STATUS_META: Record<string, { label: string; icon: any; className: string }> = {
  draft: { label: "Draft", icon: FileText, className: "bg-muted text-muted-foreground" },
  pending_payment: { label: "Pending payment", icon: Clock, className: "bg-amber-100 text-amber-800" },
  paid: { label: "Paid", icon: Clock, className: "bg-blue-100 text-blue-800" },
  pending_review: { label: "Pending review", icon: Clock, className: "bg-blue-100 text-blue-800" },
  changes_requested: { label: "Changes requested", icon: Clock, className: "bg-orange-100 text-orange-800" },
  approved: { label: "Approved", icon: CheckCircle2, className: "bg-emerald-100 text-emerald-800" },
  published: { label: "Published", icon: CheckCircle2, className: "bg-primary/10 text-primary" },
  rejected: { label: "Rejected", icon: Clock, className: "bg-red-100 text-red-700" },
  archived: { label: "Archived", icon: Clock, className: "bg-muted text-muted-foreground" },
  expired: { label: "Expired", icon: Clock, className: "bg-muted text-muted-foreground" },
};

const nairobiDay = (d: Date) => new Date(d.getTime() + 3 * 3600_000).toISOString().slice(0, 10);

// The keyphrase only drives the SEO check, so it is remembered in this browser, not in the database.
const keyName = (id: string) => `fw-blog-keyphrase-${id}`;
const readKey = (id: string) => { try { return localStorage.getItem(keyName(id)) ?? ""; } catch { return ""; } };
const writeKey = (id: string, v: string) => { try { localStorage.setItem(keyName(id), v); } catch { /* private window */ } };

function toValue(post: any | null, today: string): BlogValue {
  return {
    title: post?.title ?? "", keyphrase: post ? readKey(post.id) : "", slug: post?.slug ?? "",
    excerpt: post?.excerpt ?? "", content: post?.content ?? "", category: post?.category ?? "",
    tags: (post?.tags ?? []).join(", "), cover_image: post?.cover_image ?? "", cover_alt: post?.cover_alt ?? "",
    seo_title: post?.seo_title ?? "", seo_description: post?.seo_description ?? "",
    // A new or draft post is offered as Published: it only goes live when Save is pressed.
    status: !post || post.status === "draft" ? "published" : post.status,
    date: post?.published_at ? nairobiDay(new Date(post.published_at)) : today,
  };
}

/** Write or edit a blog post. Admins publish directly; everyone else continues to a package. */
export function BlogForm({ post, isAdmin }: { post: any | null; isAdmin: boolean }) {
  const nav = useNavigate();
  const qc = useQueryClient();
  const saveDraft = useServerFn(saveBlogDraft);
  const saveAdmin = useServerFn(adminSaveBlogPost);
  const today = nairobiDay(new Date());
  const [state, setState] = useState<BlogValue>(() => toValue(post, today));
  const [stored, setStored] = useState<string>(post?.status ?? "draft");
  const [liveSlug, setLiveSlug] = useState<string>(post?.slug ?? "");
  const [busy, setBusy] = useState<"draft" | "main" | null>(null);
  const [autoSaving, setAutoSaving] = useState(false);
  const [note, setNote] = useState(post ? "All changes saved" : "Not saved yet");
  const id = useRef<string | null>(post?.id ?? null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlight = useRef<Promise<unknown>>(Promise.resolve());
  const latest = useRef(state);
  const touched = useRef(false);
  latest.current = state;

  const isDraft = ["draft", "changes_requested", "rejected"].includes(stored);
  const readOnly = !isAdmin && !isDraft;
  const longEnough = state.title.trim().length >= 3 && state.content.trim().length >= 20;

  async function send(status: "published" | "draft" | "keep") {
    const v = latest.current;
    const data = {
      ...(id.current ? { id: id.current } : {}),
      title: v.title, slug: v.slug || blogSlug(v.keyphrase) || undefined, excerpt: v.excerpt || undefined,
      content: v.content, category: v.category || "guides",
      tags: v.tags.split(",").map((t) => t.trim()).filter(Boolean),
      cover_image: v.cover_image || undefined, cover_alt: (v.cover_image && v.cover_alt) || undefined, seo_title: v.seo_title || undefined,
      seo_description: v.seo_description || undefined, reading_minutes: readingMinutes(v.content),
    };
    const res: any = isAdmin
      ? await saveAdmin({ data: { ...data, status, date: v.date || undefined } })
      : await saveDraft({ data });
    if (!res?.id) throw new Error("Save failed");
    id.current = res.id;
    writeKey(res.id, v.keyphrase);
    if (res.status) setStored(res.status);
    if (res.slug) setLiveSlug(res.slug);
    setNote(`Saved ${new Date().toLocaleTimeString()}`);
    return res as { id: string; slug: string };
  }

  /** One save at a time, so a first autosave and a button press cannot create two posts. */
  function queue(status: "published" | "draft" | "keep") {
    const run = inFlight.current.catch(() => {}).then(() => send(status));
    inFlight.current = run;
    return run;
  }

  function change(v: BlogValue) { touched.current = true; setState(v); }

  // Autosave drafts only. A live post changes on the website only when the button is pressed.
  useEffect(() => {
    if (!touched.current || !isDraft || !longEnough || busy) return;
    timer.current = setTimeout(async () => {
      setAutoSaving(true);
      try { await queue("keep"); } catch { setNote("Not saved. Press Save draft."); }
      finally { setAutoSaving(false); }
    }, 2000);
    return () => { if (timer.current) clearTimeout(timer.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  async function submit(kind: "draft" | "main") {
    if (state.title.trim().length < 3) return toast.error("Write a title first");
    if (state.content.trim().length < 20) return toast.error("Write more of the article first");
    const publishing = kind === "main" && (!isAdmin || state.status === "published");
    if (publishing && !state.category) return toast.error("Choose a topic first");
    if (timer.current) clearTimeout(timer.current);
    setBusy(kind);
    try {
      const status = kind === "draft" ? "draft" : state.status === "published" || state.status === "draft" ? state.status : "keep";
      const res = await queue(status);
      touched.current = false;
      qc.invalidateQueries({ queryKey: ["my-blog-posts"] });
      qc.invalidateQueries({ queryKey: ["admin-all-blog-posts"] });
      qc.invalidateQueries({ queryKey: ["my-blog-post", res.id] });
      if (kind === "main" && !isAdmin) {
        toast.success("Now choose a package to publish");
        return void nav({ to: "/dashboard/blog/$id/pay", params: { id: res.id } });
      }
      toast.success(status === "published" ? "Your post is live" : status === "draft" ? "Draft saved" : "Changes saved");
      if (!post) nav({ to: "/dashboard/blog/$id/edit", params: { id: res.id } });
    } catch (e: any) {
      toast.error(e?.message ?? "Save failed");
    } finally {
      setBusy(null);
    }
  }

  const meta = STATUS_META[stored] ?? STATUS_META.draft;
  const StatusIcon = meta.icon;
  const mainLabel = !isAdmin ? "Continue to publish"
    : state.status === "published" ? (stored === "published" ? "Save changes" : "Publish") : "Save";

  const buttons = !readOnly && (
    <div className="flex items-center gap-2 flex-wrap">
      {stored === "published" && (
        <a href={`/blog/${liveSlug}`} target="_blank" rel="noreferrer" className="btn-ghost inline-flex items-center gap-2 text-sm">
          <ExternalLink className="h-4 w-4" /> View post
        </a>
      )}
      {isDraft && (
        <button type="button" onClick={() => submit("draft")} disabled={!!busy} className="btn-ghost inline-flex items-center gap-2 text-sm">
          {busy === "draft" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save draft
        </button>
      )}
      <button type="button" onClick={() => submit("main")} disabled={!!busy} className="btn-primary btn-primary-hover inline-flex items-center gap-2 text-sm">
        {busy === "main" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} {mainLabel}
      </button>
    </div>
  );

  return (
    <>
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl font-bold">{post ? "Edit blog post" : "Write a blog"}</h1>
            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${meta.className}`}>
              <StatusIcon className="h-3 w-3" /> {meta.label}
            </span>
            {isDraft && <span className="text-xs text-muted-foreground">{autoSaving ? "Saving…" : note}</span>}
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            {readOnly ? "This post is locked (already submitted or published)."
              : isDraft ? "Your draft saves by itself as you type."
              : "Changes show on the website after you save."}
          </p>
        </div>
        {buttons}
      </div>

      {post?.admin_notes && ["changes_requested", "rejected"].includes(stored) && (
        <div className="mt-4 rounded-lg border border-orange-200 bg-orange-50 p-3 text-sm text-orange-900">
          <strong>Admin note:</strong> {post.admin_notes}
        </div>
      )}

      <fieldset disabled={readOnly} className={`mt-6 min-w-0 ${readOnly ? "opacity-70 pointer-events-none" : ""}`}>
        <BlogEditor
          initial={state} onChange={change} isAdmin={isAdmin} isLive={stored === "published"} today={today}
          otherStatus={!["draft", "published"].includes(post?.status ?? "draft") ? { value: post.status, label: STATUS_META[post.status]?.label ?? post.status } : undefined}
        />
      </fieldset>
      {buttons && <div className="mt-6 flex justify-end">{buttons}</div>}
    </>
  );
}
