import { useDeferredValue, useMemo, useRef, useState, type ClipboardEvent } from "react";
import { toast } from "sonner";
import { renderMarkdown } from "@/lib/markdown";
import { articlePhotos, changePhoto, insertPhoto, photoCode, removePhoto, uploadBlogPhoto } from "@/lib/blog-photos";
import { isArticlePaste, readPaste } from "@/lib/blog-paste";
import { blogSlug, overallLight, readabilityChecks, seoChecks, youtubeId, type Light, type SeoCheck } from "@/lib/blog-seo";
import { Bold, Italic, List, ListOrdered, Link as LinkIcon, Image as ImageIcon, Heading2, Heading3, Quote, Table, Youtube, Loader2, Eye, PencilLine } from "lucide-react";

export type BlogValue = {
  title: string;
  keyphrase: string;
  slug: string;
  excerpt: string;
  content: string;
  category: string;
  tags: string;
  cover_image: string;
  cover_alt: string;
  seo_title: string;
  seo_description: string;
  status: string;
  date: string;
};

type Props = {
  initial: BlogValue;
  onChange: (v: BlogValue) => void;
  /** Admins choose the status and date themselves. */
  isAdmin: boolean;
  /** The post's web address is already public. */
  isLive: boolean;
  /** Set when the post is in a stage other than draft or published. */
  otherStatus?: { value: string; label: string };
  today: string;
};

const TOPICS: [string, string][] = [
  ["guides", "Guides"], ["market-updates", "Market updates"], ["market-reports", "Market reports"],
  ["investment", "Investment"], ["lifestyle", "Lifestyle"], ["legal", "Legal"], ["news", "News"],
];

function insertAt(text: string, sel: [number, number], before: string, after = "", placeholder = "") {
  const [s, e] = sel;
  const selected = text.slice(s, e) || placeholder;
  return {
    text: text.slice(0, s) + before + selected + after + text.slice(e),
    cursor: s + before.length + selected.length + after.length,
  };
}

export function BlogEditor({ initial, onChange, isAdmin, isLive, otherStatus, today }: Props) {
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [uploading, setUploading] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);

  const latest = useRef(initial);
  latest.current = initial;
  /** Where the writer last was in the article, so a photo lands there. */
  const cursor = useRef<number | null>(null);
  const photos = useMemo(() => articlePhotos(initial.content), [initial.content]);

  const html = useMemo(() => (tab === "preview" ? renderMarkdown(initial.content || "*Nothing to preview yet.*") : ""), [tab, initial.content]);

  function set<K extends keyof BlogValue>(k: K, v: BlogValue[K]) {
    onChange({ ...initial, [k]: v });
  }

  function wrap(before: string, after = "", placeholder = "") {
    const ta = document.getElementById("blog-content") as HTMLTextAreaElement | null;
    if (!ta) return;
    const res = insertAt(initial.content, [ta.selectionStart, ta.selectionEnd], before, after, placeholder);
    set("content", res.text);
    requestAnimationFrame(() => { ta.focus(); ta.selectionStart = ta.selectionEnd = res.cursor; });
  }

  /** A finished article pasted in is split into title, headings, paragraphs and lists. */
  function onPaste(e: ClipboardEvent<HTMLTextAreaElement>) {
    const picture = Array.from(e.clipboardData.files).find((f) => f.type.startsWith("image/"));
    if (picture && !e.clipboardData.getData("text/plain").trim()) {
      e.preventDefault();
      cursor.current = e.currentTarget.selectionEnd;
      return void uploadImage(picture, "content");
    }
    const htmlText = e.clipboardData.getData("text/html");
    const plain = e.clipboardData.getData("text/plain");
    if (!isArticlePaste(htmlText, plain)) return;
    const ta = e.currentTarget;
    const before = initial;
    const [from, to] = [ta.selectionStart, ta.selectionEnd];
    const whole = !(before.content.slice(0, from) + before.content.slice(to)).trim();
    let art: ReturnType<typeof readPaste>;
    try { art = readPaste(htmlText, plain, whole); } catch { return; }
    if (!art.content.trim()) return;
    e.preventDefault();

    if (whole) {
      const lines = art.title && before.title.trim() && before.title.trim() !== art.title ? `The title you typed was kept.` : "";
      onChange({
        ...before,
        content: art.content,
        title: before.title.trim() ? before.title : art.title.slice(0, 200),
        keyphrase: before.keyphrase || (art.extras.keyphrase ?? "").slice(0, 100),
        slug: before.slug || (art.extras.slug ? blogSlug(art.extras.slug.replace(/^.*\/(?=[^/]+\/?$)/, "")) : ""),
        seo_title: before.seo_title || (art.extras.seo_title ?? "").slice(0, 120),
        seo_description: before.seo_description || (art.extras.seo_description ?? "").slice(0, 300),
      });
      setTab("preview");
      if (lines) toast.info(lines);
    } else {
      const head = before.content.slice(0, from).replace(/\s+$/, "");
      const tail = before.content.slice(to).replace(/^\s+/, "");
      onChange({ ...before, content: [head, art.content, tail].filter(Boolean).join("\n\n") });
    }
    toast.success(`Pasted: ${art.headings} heading${art.headings === 1 ? "" : "s"} and ${art.paragraphs} paragraph${art.paragraphs === 1 ? "" : "s"} found`, {
      description: whole ? "This is how readers will see it. Press Write to change anything." : undefined,
      action: { label: "Undo", onClick: () => { onChange(before); setTab("write"); } },
      duration: 10000,
    });
    if (art.photosLeftOut) toast.info("Photos are not copied when you paste. Add them with the Photo button.", { duration: 10000 });
  }

  async function uploadImage(file: File, into: "content" | "cover") {
    const setLoad = into === "cover" ? setUploadingCover : setUploading;
    setLoad(true);
    try {
      const url = await uploadBlogPhoto(file);
      // Read the newest text: the writer may have kept typing during the upload.
      const now = latest.current;
      if (into === "cover") {
        onChange({ ...now, cover_image: url, cover_alt: "" });
        toast.success("Cover photo added. Now describe it.");
        setTimeout(() => document.getElementById("blog-cover-alt")?.focus(), 150);
      } else {
        const code = photoCode("", "", url);
        const box = document.getElementById("blog-content") as HTMLTextAreaElement | null;
        // Not clicked into the article yet: add the photo at the end.
        const at = cursor.current === null ? now.content.length : box?.selectionEnd ?? cursor.current;
        const content = insertPhoto(now.content, at, code);
        cursor.current = content.indexOf(code) + code.length;
        onChange({ ...now, content });
        toast.success("Photo added. Now describe it under the article.");
        const index = articlePhotos(content).findIndex((p) => p.url === url);
        setTimeout(() => document.getElementById(`blog-photo-alt-${index}`)?.focus(), 150);
      }
    } catch (e: any) { toast.error(e?.message ?? "The photo was not added. Please try again."); }
    finally { setLoad(false); }
  }

  const field = "mt-1 w-full rounded-lg border border-border bg-field px-3 py-2.5 text-base";
  const label = "text-sm font-semibold";
  const hint = "mt-1 text-xs text-muted-foreground";
  const optional = <span className="font-normal text-muted-foreground">(optional)</span>;
  // Typing stays smooth: the checks catch up a moment later on long articles.
  const settled = useDeferredValue(initial);
  const seo = useMemo(() => seoChecks(settled), [settled]);
  const readability = useMemo(() => readabilityChecks(settled.content), [settled.content]);
  const topics = !initial.category || TOPICS.some(([v]) => v === initial.category)
    ? TOPICS : [...TOPICS, [initial.category, initial.category] as [string, string]];
  return (
    // One wide column, top to bottom, so the article box gets the full width of the page.
    <div className="space-y-5">
      <div>
        <label className={label}>Title</label>
        <input
          value={initial.title} onChange={(e) => set("title", e.target.value)}
          placeholder="e.g. 10 things to know before buying land in Kiambu"
          className="mt-1 w-full rounded-lg border border-border bg-field px-3 py-3 text-xl font-semibold"
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <label className={label} htmlFor="blog-keyphrase">Keyphrase {optional}</label>
          <input id="blog-keyphrase" value={initial.keyphrase} onChange={(e) => set("keyphrase", e.target.value)} maxLength={100} className={field} />
          <p className={hint}>The words people type into Google. For example: plots for sale in Katani.</p>
        </div>
        <div>
          <label className={label} htmlFor="blog-slug">Web address name {optional}</label>
          <input id="blog-slug" value={initial.slug} maxLength={96}
            onChange={(e) => set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))}
            placeholder={blogSlug(initial.keyphrase || initial.title)} className={field} />
          <p className={hint}>
            {isLive
              ? "This post is live. If you change its address, the old link stops working."
              : "The end of the link. Keep it to 3 to 5 words. Leave blank to use the keyphrase."}
          </p>
        </div>
        <div>
          <label className={label} htmlFor="blog-topic">Topic</label>
          <select id="blog-topic" value={initial.category} onChange={(e) => set("category", e.target.value)} className={field}>
            <option value="">Choose a topic</option>
            {topics.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <p className={hint}>Visitors use topics to find similar articles.</p>
        </div>
        {isAdmin && (
          <>
            <div>
              <label className={label} htmlFor="blog-date">Date</label>
              <input id="blog-date" type="date" max={today} value={initial.date} onChange={(e) => set("date", e.target.value)} className={field} />
              <p className={hint}>The date readers see on the article.</p>
            </div>
            <div>
              <label className={label} htmlFor="blog-status">Status</label>
              <select id="blog-status" value={initial.status} onChange={(e) => set("status", e.target.value)} className={field}>
                {otherStatus && <option value={otherStatus.value}>{otherStatus.label} (no change)</option>}
                <option value="published">Published</option>
                <option value="draft">Draft</option>
              </select>
              <p className={hint}>Published shows it on the website when you save. Draft keeps it hidden.</p>
            </div>
          </>
        )}
      </div>

      <div>
        <label className={label} htmlFor="blog-summary">Summary</label>
        <textarea id="blog-summary"
          value={initial.excerpt} onChange={(e) => set("excerpt", e.target.value)}
          rows={2} maxLength={400}
          placeholder="One or two sentences shown on the blog list and when the link is shared."
          className={field}
        />
      </div>

      <div>
        <label className={label}>Article</label>
        <div className="mt-1 rounded-xl border border-border bg-card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/50 px-2 py-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <ToolbarBtn onClick={() => wrap("\n## ", "", "Heading")} icon={Heading2} label="Heading" />
              <ToolbarBtn onClick={() => wrap("\n### ", "", "Heading")} icon={Heading3} label="Small heading" />
              <ToolbarBtn onClick={() => wrap("**", "**", "bold")} icon={Bold} label="Bold" />
              <ToolbarBtn onClick={() => wrap("*", "*", "italic")} icon={Italic} label="Italic" />
              <ToolbarBtn onClick={() => wrap("\n- ", "", "list item")} icon={List} label="List" />
              <ToolbarBtn onClick={() => wrap("\n1. ", "", "list item")} icon={ListOrdered} label="Numbered" />
              <ToolbarBtn onClick={() => wrap("\n> ", "", "quote")} icon={Quote} label="Quote" />
              <ToolbarBtn
                onClick={() => { const url = prompt("Link address (https://...)"); if (!url) return; wrap("[", `](${url})`, "link text"); }}
                icon={LinkIcon} label="Link"
              />
              <ToolbarBtn onClick={() => wrap("\n| Col A | Col B |\n| --- | --- |\n| Cell | Cell |\n")} icon={Table} label="Table" />
              <ToolbarBtn
                onClick={() => {
                  const url = prompt("YouTube link"); if (!url) return;
                  const id = youtubeId(url);
                  if (!id) return void toast.error("That does not look like a YouTube link");
                  wrap(`\n\n[youtube:${id}]\n\n`);
                }}
                icon={Youtube} label="YouTube"
              />
              <label className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1.5 text-sm font-medium hover:bg-muted cursor-pointer">
                {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageIcon className="h-4 w-4" />}
                Photo
                <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadImage(f, "content"); e.currentTarget.value = ""; }} />
              </label>
            </div>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => setTab("write")}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold ${tab === "write" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}>
                <PencilLine className="h-4 w-4" /> Write
              </button>
              <button type="button" id="blog-preview-tab" onClick={() => setTab("preview")}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold ${tab === "preview" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}>
                <Eye className="h-4 w-4" /> Preview
              </button>
            </div>
          </div>

          {tab === "write" ? (
            <textarea
              id="blog-content" value={initial.content} onChange={(e) => set("content", e.target.value)} onPaste={onPaste}
              onSelect={(e) => { cursor.current = e.currentTarget.selectionEnd; }}
              placeholder="Paste your finished article here, or start writing. Headings, paragraphs and lists are found for you."
              className="block w-full min-h-[65vh] bg-field px-5 py-4 text-base leading-relaxed focus:outline-none resize-y"
            />
          ) : (
            <div className="bg-background px-6 py-5 min-h-[65vh]">
              {initial.title && <h1 className="text-3xl font-extrabold leading-tight text-primary md:text-4xl">{initial.title}</h1>}
              <div className="blog-article" dangerouslySetInnerHTML={{ __html: html }} />
            </div>
          )}
        </div>
        <p className="mt-1.5 text-xs text-muted-foreground">
          The title above is the main heading (H1). In the article, ## starts a heading (H2), ### starts a smaller heading (H3), - starts a list item and **text** is bold. Press Preview to see the colours.
        </p>
      </div>

      {photos.length > 0 && (
        <section className="rounded-xl border border-border bg-card p-5" aria-label="Photos in this article">
          <h2 className="text-lg font-bold">Photos in this article ({photos.length})</h2>
          <p className={hint}>Say what each photo shows. Google reads the description, and so do people who cannot see the photo.</p>
          <ul className="mt-4 space-y-5">
            {photos.map((p) => (
              <li key={`${p.index}-${p.url}`} className="grid gap-4 sm:grid-cols-[180px_minmax(0,1fr)]">
                <img src={p.url} alt={p.alt} className="h-32 w-full rounded-lg border border-border bg-muted object-cover" />
                <div className="space-y-3">
                  <div>
                    <label className={label} htmlFor={`blog-photo-alt-${p.index}`}>Photo description</label>
                    <input id={`blog-photo-alt-${p.index}`} value={p.alt} maxLength={200}
                      onChange={(e) => set("content", changePhoto(initial.content, p.index, e.target.value, p.caption))}
                      placeholder="e.g. Fenced plot for sale in Katani with a red gate" className={field} />
                  </div>
                  <div>
                    <label className={label} htmlFor={`blog-photo-caption-${p.index}`}>Caption {optional}</label>
                    <input id={`blog-photo-caption-${p.index}`} value={p.caption} maxLength={200}
                      onChange={(e) => set("content", changePhoto(initial.content, p.index, p.alt, e.target.value))}
                      placeholder="Words readers see under the photo" className={field} />
                  </div>
                  <button type="button" onClick={() => set("content", removePhoto(initial.content, p.index))}
                    className="text-sm font-semibold text-red-700 hover:underline">Remove photo</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <CheckPanel title="SEO check" note="These help people find the article on Google. You can publish without all of them." checks={seo} />
      <CheckPanel title="Readability check" note="These help visitors read the article easily." checks={readability} />

      <div>
        <label className={label}>Cover photo</label>
        {initial.cover_image ? (
          <div className="mt-1 relative">
            <img src={initial.cover_image} alt="" className="w-full h-64 object-cover rounded-xl" />
            <button type="button" onClick={() => onChange({ ...initial, cover_image: "", cover_alt: "" })}
              className="absolute top-3 right-3 rounded-full bg-black/60 text-white text-xs font-semibold px-3 py-1">Remove</button>
          </div>
        ) : (
          <label className="mt-1 flex flex-col items-center justify-center h-40 rounded-xl border-2 border-dashed border-border cursor-pointer hover:bg-muted/50">
            {uploadingCover ? <Loader2 className="h-6 w-6 animate-spin" /> : <ImageIcon className="h-7 w-7 text-muted-foreground" />}
            <span className="mt-2 px-4 text-center text-sm text-muted-foreground">Click to upload a cover photo (wide photos look best)</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadImage(f, "cover"); e.currentTarget.value = ""; }} />
          </label>
        )}
        <p className={hint}>JPG, PNG or WebP.</p>
        {initial.cover_image && (
          <div className="mt-3">
            <label className={label} htmlFor="blog-cover-alt">Cover photo description</label>
            <input id="blog-cover-alt" value={initial.cover_alt} maxLength={200} onChange={(e) => set("cover_alt", e.target.value)}
              placeholder="e.g. Buyer checking a title deed at a land office in Nairobi" className={field} />
            <p className={hint}>Say what the photo shows. If you leave this empty, the article title is used.</p>
          </div>
        )}
      </div>

      <div>
        <label className={label} htmlFor="blog-tags">Tags {optional}</label>
        <input id="blog-tags" value={initial.tags} onChange={(e) => set("tags", e.target.value)} placeholder="kenya, land, kiambu" className={field} />
        <p className={hint}>Separate them with commas.</p>
      </div>

      <div className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div>
          <div className="text-sm font-bold">Google settings <span className="font-normal text-muted-foreground">(optional)</span></div>
          <p className="text-xs text-muted-foreground">How the post appears in Google search. Leave blank to use the title and summary.</p>
        </div>
        <div>
          <div>
            <label className={label}>Title in Google</label>
            <input value={initial.seo_title} onChange={(e) => set("seo_title", e.target.value)}
              maxLength={120} placeholder="Leave blank to use the title" className={field} />
          </div>
        </div>
        <div>
          <label className={label}>Description in Google</label>
          <textarea value={initial.seo_description} onChange={(e) => set("seo_description", e.target.value)}
            rows={2} maxLength={300} placeholder="Leave blank to use the summary" className={field} />
        </div>
      </div>
    </div>
  );
}

function ToolbarBtn({ onClick, icon: Icon, label }: { onClick: () => void; icon: any; label: string }) {
  return (
    <button type="button" onClick={onClick} title={label}
      className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1.5 text-sm font-medium hover:bg-muted">
      <Icon className="h-4 w-4" /> {label}
    </button>
  );
}

const LIGHTS: Record<Light, { dot: string; heading: string; overall: string }> = {
  bad: { dot: "bg-red-600", heading: "Problems", overall: "Needs work" },
  ok: { dot: "bg-amber-500", heading: "Can be better", overall: "OK" },
  good: { dot: "bg-green-600", heading: "Good", overall: "Good" },
};

function CheckPanel({ title, note, checks }: { title: string; note: string; checks: SeoCheck[] }) {
  const overall = LIGHTS[overallLight(checks)];
  return (
    <section className="rounded-xl border border-border bg-card p-5" aria-label={title}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold">{title}</h2>
        <span className="inline-flex items-center gap-2 text-sm font-semibold">
          <span className={`h-3 w-3 rounded-full ${overall.dot}`} aria-hidden="true" /> {overall.overall}
        </span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">{note}</p>
      {(["bad", "ok", "good"] as const).map((light) => {
        const group = checks.filter((c) => c.light === light);
        if (!group.length) return null;
        return (
          <div key={light} className="mt-4">
            <h3 className="text-sm font-bold">{LIGHTS[light].heading} ({group.length})</h3>
            <ul className="mt-2 grid gap-x-6 gap-y-2 md:grid-cols-2">
              {group.map((c) => (
                <li key={c.label} className="flex items-start gap-2.5 text-sm">
                  <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${LIGHTS[light].dot}`} aria-hidden="true" />
                  <span><span className="font-semibold">{c.label}:</span> <span className="text-muted-foreground">{c.tip}</span></span>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
