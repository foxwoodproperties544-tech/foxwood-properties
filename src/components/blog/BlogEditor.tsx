import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { renderMarkdown } from "@/lib/markdown";
import { Bold, Italic, List, ListOrdered, Link as LinkIcon, Image as ImageIcon, Heading2, Heading3, Quote, Table, Youtube, Loader2, Eye, PencilLine } from "lucide-react";

type Props = {
  initial: {
    title: string;
    slug: string;
    excerpt: string;
    content: string;
    category: string;
    tags: string;
    cover_image: string;
    seo_title: string;
    seo_description: string;
    reading_minutes: number;
  };
  onChange: (v: Props["initial"]) => void;
};

const CATEGORIES = ["guides", "market-updates", "investment", "lifestyle", "legal", "news"];

function insertAt(text: string, sel: [number, number], before: string, after = "", placeholder = "") {
  const [s, e] = sel;
  const selected = text.slice(s, e) || placeholder;
  return {
    text: text.slice(0, s) + before + selected + after + text.slice(e),
    cursor: s + before.length + selected.length + after.length,
  };
}

export function BlogEditor({ initial, onChange }: Props) {
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [uploading, setUploading] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);

  const html = useMemo(() => (tab === "preview" ? renderMarkdown(initial.content || "*Nothing to preview yet.*") : ""), [tab, initial.content]);

  function set<K extends keyof Props["initial"]>(k: K, v: Props["initial"][K]) {
    onChange({ ...initial, [k]: v });
  }

  function wrap(before: string, after = "", placeholder = "") {
    const ta = document.getElementById("blog-content") as HTMLTextAreaElement | null;
    if (!ta) return;
    const res = insertAt(initial.content, [ta.selectionStart, ta.selectionEnd], before, after, placeholder);
    set("content", res.text);
    requestAnimationFrame(() => { ta.focus(); ta.selectionStart = ta.selectionEnd = res.cursor; });
  }

  async function uploadImage(file: File, into: "content" | "cover") {
    if (file.size > 5 * 1024 * 1024) return toast.error("Image must be under 5MB");
    const setLoad = into === "cover" ? setUploadingCover : setUploading;
    setLoad(true);
    try {
      const path = `posts/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.-]/g, "_")}`;
      const { error } = await supabase.storage.from("blog-images").upload(path, file);
      if (error) throw error;
      const { data: pub } = supabase.storage.from("blog-images").getPublicUrl(path);
      const url = pub.publicUrl;
      if (into === "cover") set("cover_image", url);
      else wrap(`![alt text](${url})`, "", "");
      toast.success("Image uploaded");
    } catch (e: any) { toast.error(e.message ?? "Upload failed"); }
    finally { setLoad(false); }
  }

  const field = "mt-1 w-full rounded-lg border border-border bg-field px-3 py-2.5 text-base";
  const label = "text-sm font-semibold";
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

      <div>
        <label className={label}>Summary</label>
        <textarea
          value={initial.excerpt} onChange={(e) => set("excerpt", e.target.value)}
          rows={2} maxLength={400}
          placeholder="One or two sentences shown on the blog list and when the link is shared."
          className={field}
        />
      </div>

      <div className="grid gap-4 md:grid-cols-[1fr_1fr_160px]">
        <div>
          <label className={label}>Category</label>
          <select value={initial.category} onChange={(e) => set("category", e.target.value)} className={field}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label className={label}>Tags <span className="font-normal text-muted-foreground">(separate with commas)</span></label>
          <input value={initial.tags} onChange={(e) => set("tags", e.target.value)} placeholder="kenya, land, kiambu" className={field} />
        </div>
        <div>
          <label className={label}>Reading minutes</label>
          <input type="number" min={1} max={120} value={initial.reading_minutes}
            onChange={(e) => set("reading_minutes", Number(e.target.value))} className={field} />
        </div>
      </div>

      <div>
        <label className={label}>Cover photo</label>
        {initial.cover_image ? (
          <div className="mt-1 relative">
            <img src={initial.cover_image} alt="Cover" className="w-full h-64 object-cover rounded-xl" />
            <button type="button" onClick={() => set("cover_image", "")}
              className="absolute top-3 right-3 rounded-full bg-black/60 text-white text-xs font-semibold px-3 py-1">Remove</button>
          </div>
        ) : (
          <label className="mt-1 flex flex-col items-center justify-center h-40 rounded-xl border-2 border-dashed border-border cursor-pointer hover:bg-muted/50">
            {uploadingCover ? <Loader2 className="h-6 w-6 animate-spin" /> : <ImageIcon className="h-7 w-7 text-muted-foreground" />}
            <span className="mt-2 text-sm text-muted-foreground">Click to upload a cover photo (wide photos look best)</span>
            <input type="file" accept="image/*" className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadImage(f, "cover"); e.currentTarget.value = ""; }} />
          </label>
        )}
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
                onClick={() => { const url = prompt("YouTube link"); if (!url) return; wrap(`\n\n@[youtube](${url})\n\n`); }}
                icon={Youtube} label="YouTube"
              />
              <label className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1.5 text-sm font-medium hover:bg-muted cursor-pointer">
                {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageIcon className="h-4 w-4" />}
                Photo
                <input type="file" accept="image/*" className="hidden"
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
              id="blog-content" value={initial.content} onChange={(e) => set("content", e.target.value)}
              placeholder="Start writing your article here. Use the buttons above for headings, bold text, lists, links and photos."
              className="block w-full min-h-[65vh] bg-field px-5 py-4 text-base leading-relaxed focus:outline-none resize-y"
            />
          ) : (
            <div className="prose prose-base max-w-none px-6 py-5 bg-background min-h-[65vh]"
              dangerouslySetInnerHTML={{ __html: html }} />
          )}
        </div>
        <p className="mt-1.5 text-xs text-muted-foreground">
          The title above is the main heading. In the article, a line starting with ## is a heading and ### a smaller heading; - starts a list item; **text** is bold.
        </p>
      </div>

      <div className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div>
          <div className="text-sm font-bold">Google settings <span className="font-normal text-muted-foreground">(optional)</span></div>
          <p className="text-xs text-muted-foreground">How the post appears in Google search. Leave blank to use the title and summary.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className={label}>Web address name</label>
            <input value={initial.slug} onChange={(e) => set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))}
              placeholder="made from the title" maxLength={120} className={field} />
          </div>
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
