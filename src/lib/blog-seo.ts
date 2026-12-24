/** Simple writing checks shown under the blog editor. They are guidance, not a ranking promise. */
export type SeoInput = {
  title: string; keyphrase: string; slug: string; excerpt: string; content: string;
  cover_image: string; seo_title: string; seo_description: string;
};
export type SeoCheck = { ok: boolean; label: string; tip: string };

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const has = (text: string, phrase: string) => ` ${norm(text)} `.includes(` ${phrase} `);

/** Words a reader sees: photos, video codes, link addresses and symbols do not count. */
export function plainText(md: string): string {
  return md
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[(youtube|pdf):[^\]]*\]/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^\s*(#{1,6}|>|-|\d+\.)\s+/gm, "")
    .replace(/[*`|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function wordCount(md: string): number {
  const t = plainText(md);
  return t ? t.split(" ").length : 0;
}

export function readingMinutes(md: string): number {
  return Math.min(120, Math.max(1, Math.round(wordCount(md) / 200)));
}

export function blogSlug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 96);
}

/** The 11-character video id from any common YouTube link, or null. */
export function youtubeId(url: string): string | null {
  return /(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/)([\w-]{11})/.exec(url)?.[1] ?? null;
}

export function seoChecks(v: SeoInput): SeoCheck[] {
  const key = norm(v.keyphrase);
  const title = (v.seo_title || v.title).trim();
  const desc = (v.seo_description || v.excerpt).trim();
  const slug = blogSlug(v.slug || v.keyphrase || v.title);
  const words = wordCount(v.content);
  const headings = [...v.content.matchAll(/^#{2,3}\s+(.+)$/gm)].map((m) => m[1]);
  const photos = [...v.content.matchAll(/!\[([^\]]*)\]\(/g)].map((m) => m[1].trim());
  const intro = plainText(v.content).split(" ").slice(0, 100).join(" ");
  const ownLink = /(^|[^!])\[[^\]]+\]\((\/|https?:\/\/(www\.)?foxwoodproperties\.co\.ke)/.test(v.content);

  const list: SeoCheck[] = [
    { ok: !!key, label: "Keyphrase added", tip: "Add the words people would type into Google." },
  ];
  if (key) list.push(
    { ok: has(title, key), label: "Keyphrase in the title", tip: "Use the keyphrase in the title." },
    { ok: has(slug, key), label: "Keyphrase in the web address", tip: "Use the keyphrase in the web address name." },
    { ok: has(intro, key), label: "Keyphrase near the start", tip: "Use the keyphrase in the first paragraph." },
    { ok: headings.some((h) => has(h, key)), label: "Keyphrase in a heading", tip: "Use the keyphrase in at least one heading." },
  );
  list.push(
    { ok: title.length >= 30 && title.length <= 60, label: `Title length (${title.length} letters)`, tip: "Aim for 30 to 60 letters so Google shows it all." },
    { ok: desc.length >= 70 && desc.length <= 160, label: `Summary length (${desc.length} letters)`, tip: "Aim for 70 to 160 letters." },
    { ok: words >= 600, label: `Article length (${words} words)`, tip: "Aim for 600 words or more." },
    { ok: headings.length >= 2, label: `Headings (${headings.length})`, tip: "Split the article with at least 2 headings." },
    { ok: ownLink, label: "Link to another Foxwood page", tip: "Link to a property, a location or another article." },
    { ok: !!v.cover_image, label: "Cover photo added", tip: "Add a cover photo below." },
  );
  if (photos.length) list.push({
    ok: photos.every((a) => a.length > 3 && a !== "describe this photo" && !/\.(jpe?g|png|webp|gif|avif)$/i.test(a)),
    label: "Photos described", tip: "Write what each photo shows between the [ ] brackets.",
  });
  return list;
}
