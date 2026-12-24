/**
 * SEO and readability checks shown under the blog editor.
 * Limits follow the published criteria most writers know (red, orange, green). Guidance, not a ranking promise.
 */
export type SeoInput = {
  title: string; keyphrase: string; slug: string; excerpt: string; content: string;
  cover_image: string; seo_title: string; seo_description: string;
};
export type Light = "good" | "ok" | "bad";
export type SeoCheck = { light: Light; label: string; tip: string };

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

/* ---------- words and sentences ---------- */

const FUNCTION_WORDS = new Set(("a an the and or but nor so yet of in on at to for from by with about into over under near " +
  "is are was were be been being am do does did has have had can could will would shall should may might must " +
  "i you he she it we they me him her us them my your his its our their this that these those there here " +
  "what which who whom whose when where why how as if than then not no very more most some any all each every up out off").split(" "));

const words = (s: string) => s.toLowerCase().replace(/[\u2019']/g, "").match(/[\p{L}\p{N}]+/gu) ?? [];
/** Treats simple singular and plural forms as the same word. */
const stem = (w: string) =>
  w.length > 4 && w.endsWith("ies") ? `${w.slice(0, -3)}y`
  : w.length > 4 && /(ss|sh|ch|x|z)es$/.test(w) ? w.slice(0, -2)
  : w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w;

function keyWords(phrase: string): string[] {
  const all = words(phrase);
  const content = all.filter((w) => !FUNCTION_WORDS.has(w));
  return [...new Set((content.length ? content : all).map(stem))];
}

/** How many times every keyphrase word appears together in this text. */
function matches(text: string, keys: string[]): number {
  if (!keys.length) return 0;
  const count = new Map<string, number>();
  for (const w of words(text).map(stem)) count.set(w, (count.get(w) ?? 0) + 1);
  return Math.min(...keys.map((k) => count.get(k) ?? 0));
}

function sentencesOf(text: string): string[] {
  return text
    .replace(/\b(mr|mrs|ms|dr|eng|engr|prof|st|no|vs|etc|approx|ltd|ksh|kes|e\.g|i\.e)\./gi, "$1")
    .split(/(?<=[.!?])["')\]]*\s+(?=\S)/)
    .map((x) => x.trim()).filter((x) => words(x).length > 0);
}

type Block = { heading: boolean; list: boolean; text: string };
function blocksOf(md: string): Block[] {
  const out: Block[] = [];
  let para: string[] = [];
  const flush = () => { if (para.length) { const text = plainText(para.join("\n")); if (text) out.push({ heading: false, list: false, text }); para = []; } };
  for (const line of md.replace(/\r\n/g, "\n").split("\n")) {
    if (!line.trim() || /^\s*(\||:::|---)/.test(line)) { flush(); continue; }
    const heading = /^#{1,6}\s+/.test(line);
    const list = /^\s*(-|\d+\.)\s+/.test(line);
    if (heading || list) { flush(); const text = plainText(line); if (text) out.push({ heading, list, text }); }
    else para.push(line);
  }
  flush();
  return out;
}

/** Width of a title in Google's 20px Arial. */
function titleWidth(t: string): number {
  try {
    const ctx = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
    if (ctx) { ctx.font = "20px Arial"; return Math.round(ctx.measureText(t).width); }
  } catch { /* fall through to the estimate */ }
  return Math.round(t.length * 9.8);
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/* ---------- SEO ---------- */

export function seoChecks(v: SeoInput): SeoCheck[] {
  const out: SeoCheck[] = [];
  const add = (light: Light, label: string, tip: string) => out.push({ light, label, tip });

  const keys = keyWords(v.keyphrase);
  const phrase = words(v.keyphrase).join(" ");
  const hasKey = keys.length > 0;
  const title = (v.seo_title || v.title).trim();
  const desc = (v.seo_description || v.excerpt).trim();
  const slug = blogSlug(v.slug || v.keyphrase || v.title).replace(/-/g, " ");
  const n = wordCount(v.content);
  const blocks = blocksOf(v.content);
  const body = blocks.filter((b) => !b.heading);
  const subs = [...v.content.matchAll(/^#{2,3}\s+(.+)$/gm)].map((m) => plainText(m[1]));
  const links = [...v.content.matchAll(/(^|[^!])\[([^\]]+)\]\(([^)\s]+)\)/gm)].map((m) => ({ text: m[2], url: m[3] }));
  const isOwn = (u: string) => /^\/(?!\/)/.test(u) || /^https?:\/\/([\w-]+\.)*foxwoodproperties\.co\.ke(\/|$)/i.test(u);
  const internal = links.filter((l) => isOwn(l.url)).length;
  const outbound = links.filter((l) => /^https?:/i.test(l.url) && !isOwn(l.url)).length;
  const photos = [...v.content.matchAll(/!\[([^\]]*)\]\(/g)].map((m) => m[1].split("|")[0].trim());

  // Keyphrase length
  const kl = keyWords(v.keyphrase).length;
  if (!hasKey) add("bad", "Keyphrase length", "No keyphrase yet. Write one at the top so the other checks can work.");
  else if (kl > 8) add("bad", "Keyphrase length", `It has ${kl} main words, which is far too long. Use 4 or fewer.`);
  else if (kl > 4) add("ok", "Keyphrase length", `It has ${kl} main words. Try 4 or fewer.`);
  else add("good", "Keyphrase length", "Good length.");

  // Keyphrase in introduction
  const intro = body[0]?.text ?? "";
  if (!hasKey || !intro) add("bad", "Keyphrase in introduction", "Add a keyphrase and a first paragraph that uses it.");
  else if (sentencesOf(intro).some((x) => matches(x, keys) > 0)) add("good", "Keyphrase in introduction", "It is in one sentence of the first paragraph.");
  else if (matches(intro, keys) > 0) add("ok", "Keyphrase in introduction", "The words are in the first paragraph but in different sentences. Put them in one sentence.");
  else add("bad", "Keyphrase in introduction", "Use the keyphrase in the first paragraph.");

  // Keyphrase density
  const found = blocks.flatMap((b) => sentencesOf(b.text)).reduce((t, x) => t + matches(x, keys), 0);
  const kd = n ? (found / n) * 100 : 0;
  const times = `Found ${plural(found, "time")}`;
  if (!hasKey || !n) add("bad", "Keyphrase density", "Add a keyphrase and an article that uses it.");
  else if (!found) add("bad", "Keyphrase density", `${times}. Use the keyphrase in the article.`);
  else if (n < 200 ? found <= (n < 100 ? 1 : 2) : kd >= 0.5 && kd <= 3) add("good", "Keyphrase density", `${times}. That is right for this length.`);
  else if (n >= 200 && kd < 0.5) add("bad", "Keyphrase density", `${times}. Use it at least ${plural(Math.ceil(n * 0.005), "time")} in an article this long.`);
  else add("bad", "Keyphrase density", `${times}. That is too often; use it at most ${plural(n < 100 ? 1 : n < 200 ? 2 : Math.floor(n * 0.03), "time")}.`);

  // Keyphrase in SEO title
  const t = words(title).join(" ");
  // A leading "the", "a" and similar does not count against the title.
  const tStart = words(title).slice(Math.max(0, words(title).findIndex((w) => !FUNCTION_WORDS.has(w)))).join(" ");
  if (!hasKey || !title) add("bad", "Keyphrase in title", "Add a keyphrase and a title that uses it.");
  else if (` ${t} `.includes(` ${phrase} `)) {
    if (`${t} `.startsWith(`${phrase} `) || `${tStart} `.startsWith(`${phrase} `)) add("good", "Keyphrase in title", "The title starts with the keyphrase.");
    else add("ok", "Keyphrase in title", "It is in the title. Move it to the beginning.");
  } else if (matches(title, keys) > 0) add("ok", "Keyphrase in title", "The words are there but not as the exact keyphrase. Write it exactly.");
  else add("bad", "Keyphrase in title", "Not all the keyphrase words are in the title. Start the title with the keyphrase.");

  // Title width
  const width = titleWidth(title);
  if (!title) add("bad", "Title width", "Write a title.");
  else if (width > 600) add("bad", "Title width", "Too wide: Google will cut it off. Make it shorter, or write a shorter Title in Google below.");
  else add("good", "Title width", "It fits in Google.");

  // Meta description
  const dm = hasKey ? sentencesOf(desc).filter((x) => matches(x, keys) > 0).length : 0;
  if (!hasKey || !desc) add("bad", "Keyphrase in summary", "Write a summary that uses the keyphrase.");
  else if (!dm) add("bad", "Keyphrase in summary", "Use the keyphrase in the summary.");
  else if (dm > 2) add("bad", "Keyphrase in summary", "It is there too many times. Use it once or twice.");
  else add("good", "Keyphrase in summary", "The summary uses the keyphrase.");
  if (!desc) add("bad", "Summary length", "Write a summary of 121 to 156 letters.");
  else if (desc.length <= 120) add("ok", "Summary length", `${desc.length} letters. Make it longer: 121 to 156.`);
  else if (desc.length >= 157) add("ok", "Summary length", `${desc.length} letters. Make it shorter: 121 to 156.`);
  else add("good", "Summary length", `${desc.length} letters.`);

  // Slug
  const slugHits = keys.filter((k) => words(slug).map(stem).includes(k)).length;
  if (!hasKey) add("bad", "Keyphrase in web address", "Add a keyphrase first.");
  else if (keys.length <= 2 ? slugHits === keys.length : slugHits > keys.length / 2) add("good", "Keyphrase in web address", "The link uses the keyphrase.");
  else add("ok", "Keyphrase in web address", "Use the keyphrase in the web address name.");

  // Subheadings
  const topical = subs.filter((h) => matches(h, keys) > 0 || (keys.length > 2 && keys.filter((k) => words(h).map(stem).includes(k)).length > keys.length / 2)).length;
  const share = subs.length ? topical / subs.length : 0;
  if (!hasKey || !n) add("bad", "Keyphrase in headings", "Add a keyphrase and some text first.");
  else if (!subs.length) {
    if (n > 300) add("bad", "Keyphrase in headings", "There are no headings. Add some, and use the keyphrase in a few.");
    else add("good", "Keyphrase in headings", "A short text does not need headings.");
  } else if ((subs.length === 1 && topical === 1) || (share >= 0.3 && share <= 0.75)) add("good", "Keyphrase in headings", `${topical} of ${subs.length} headings match the keyphrase.`);
  else if (share > 0.75) add("bad", "Keyphrase in headings", `${topical} of ${subs.length} headings use the keyphrase. That is too many; keep it under three quarters.`);
  else add("bad", "Keyphrase in headings", `${topical} of ${subs.length} headings use the keyphrase. Use it in about a third or more.`);

  // Competing links
  if (hasKey && links.some((l) => matches(l.text, keys) > 0)) add("bad", "Competing links", "A link uses your keyphrase as its words. Change those words, so this page keeps the keyphrase.");
  else add("good", "Competing links", "No links use your keyphrase as their words.");

  // Links
  if (internal) add("good", "Internal links", `${plural(internal, "link")} to Foxwood pages.`);
  else add("bad", "Internal links", "Link to a Foxwood property, location or article.");
  if (outbound) add("good", "Outbound links", `${plural(outbound, "link")} to other websites.`);
  else add("bad", "Outbound links", "Link to a useful page on another website, such as a government site.");

  // Images
  // The cover photo counts as a photo, but the website shows it without a description.
  const allPhotos = photos.length + (v.cover_image ? 1 : 0);
  if (allPhotos) add("good", "Photos", plural(allPhotos, "photo") + ".");
  else add("bad", "Photos", "Add a photo.");
  if (!photos.length) add("bad", "Keyphrase in photo descriptions", "Add a photo inside the article and describe it using the keyphrase.");
  else {
    const am = photos.filter((a) => matches(a, keys) > 0).length;
    const r = am / photos.length;
    if (!hasKey) add("bad", "Keyphrase in photo descriptions", "Add a keyphrase first.");
    else if (!am) add("ok", "Keyphrase in photo descriptions", "Use the keyphrase in the words between the [ ] brackets of a photo, where it truly fits.");
    else if (photos.length >= 5 && r > 0.75) add("ok", "Keyphrase in photo descriptions", "Too many photos use the keyphrase. Describe some in other words.");
    else if (photos.length > 5 && r < 0.3) add("ok", "Keyphrase in photo descriptions", `Only ${am} of ${photos.length} photos use the keyphrase. Add it to a few more.`);
    else add("good", "Keyphrase in photo descriptions", `${am} of ${photos.length} photos use the keyphrase.`);
  }
  if (photos.some((a) => !a || a === "describe this photo" || /\.(jpe?g|png|webp|gif|avif)$/i.test(a)))
    add("ok", "Photo descriptions", "A photo still needs a description. Write what it shows between its [ ] brackets.");

  // Text length
  if (n >= 300) add("good", "Text length", `${n} words.`);
  else add(n >= 250 ? "ok" : "bad", "Text length", `${plural(n, "word")}. Write at least 300.`);

  if (/^#\s+/m.test(v.content)) add("bad", "Single main heading", "The title is already the main heading. Start headings in the article with ##, not #.");
  return out;
}

/* ---------- readability ---------- */

const TRANSITIONS = ("besides|furthermore|moreover|in addition|additionally|as well as|but|however|although|though|even though|whereas|" +
  "on the other hand|in contrast|instead|nevertheless|still|yet|despite|because|since|therefore|thus|hence|so that|as a result|consequently|" +
  "for example|for instance|such as|in other words|in fact|in particular|especially|specifically|namely|that is|first|firstly|second|secondly|" +
  "third|thirdly|next|then|after|afterwards|before|finally|lastly|meanwhile|later|until|while|once|if|unless|in case|otherwise|similarly|" +
  "likewise|also|too|above all|most importantly|in short|in summary|in conclusion|to sum up|overall|of course|clearly|indeed|generally|usually|" +
  "in general|at first|at the same time|as soon as|when|due to|rather than|regardless|for this reason").split("|");
const TRANSITION_RE = new RegExp(`(^|[^\\p{L}])(${TRANSITIONS.sort((a, b) => b.length - a.length).join("|")})(?![\\p{L}])`, "iu");

const IRREGULAR = "built|bought|sold|made|given|taken|found|held|kept|known|left|lost|paid|put|read|seen|sent|set|shown|told|written|drawn|done|grown|laid|led|met|spent|understood|brought|chosen|driven|hidden|broken|spoken|stolen|worn|won|cut|hit|let|run|begun|caught|dealt|fed|felt|forgotten|heard|hung|lent|meant|overseen|proven|taught|thought|withdrawn";
const NOT_PASSIVE = "need|indeed|speed|seed|feed|interested|tired|excited|located|related|limited|experienced|married|united|hundred|red|bed|shed|supposed";
const PASSIVE_RE = new RegExp(`\\b(am|is|are|was|were|be|been|being|gets?|got)\\s+(?:(?:not|also|often|usually|already|now|then|always|never|only|[a-z]+ly)\\s+){0,2}(?!(?:${NOT_PASSIVE})\\b)([a-z]{2,}ed|${IRREGULAR})\\b`, "i");

export function readabilityChecks(md: string): SeoCheck[] {
  const out: SeoCheck[] = [];
  const add = (light: Light, label: string, tip: string) => out.push({ light, label, tip });
  const blocks = blocksOf(md);
  const body = blocks.filter((b) => !b.heading);
  const text = body.map((b) => b.text).join(" ");
  if (text.length < 50) {
    add("bad", "Not enough text", "Write a little more and the readability checks will appear.");
    return out;
  }
  const sents = body.flatMap((b) => sentencesOf(b.text));
  const total = words(text).length;
  const pct = (k: number) => Math.round((k / sents.length) * 1000) / 10;

  // Subheading distribution: the first section is the text before any heading.
  const sections = [0];
  for (const b of blocks) if (b.heading) sections.push(0); else sections[sections.length - 1] += words(b.text).length;
  const longest = Math.max(...sections);
  if (sections.length === 1) {
    if (total > 300) add("bad", "Subheading distribution", "Long text with no headings. Add headings to split it up.");
    else add("good", "Subheading distribution", "Short enough without headings.");
  } else if (longest > 350) add("bad", "Subheading distribution", `One part runs for ${longest} words without a heading. Add a heading about every 300 words.`);
  else if (longest > 300) add("ok", "Subheading distribution", `One part runs for ${longest} words without a heading. Keep it to 300.`);
  else add("good", "Subheading distribution", "Headings are well spread.");

  const paras = body.filter((b) => !b.list).map((b) => words(b.text).length);
  const big = Math.max(0, ...paras);
  if (big > 200) add("bad", "Paragraph length", `${plural(paras.filter((x) => x > 150).length, "paragraph")} over 150 words. Split long paragraphs with an empty line.`);
  else if (big > 150) add("ok", "Paragraph length", `The longest paragraph has ${big} words. Keep each to 150.`);
  else add("good", "Paragraph length", "No paragraph is too long.");

  const long = pct(sents.filter((x) => words(x).length > 20).length);
  add(long > 30 ? "bad" : long > 25 ? "ok" : "good", "Sentence length",
    long > 25 ? `${long}% of sentences have more than 20 words. Shorten some to get to 25% or less.` : "Sentences are a good length.");

  let run = 1, worst = 1, word = "";
  const starts = sents.map((x) => { const w = words(x); return ["the", "a", "an", "this", "that", "these", "those"].includes(w[0] ?? "") && w[1] ? `${w[0]} ${w[1]}` : w[0] ?? ""; });
  for (let i = 1; i < starts.length; i++) { run = starts[i] === starts[i - 1] ? run + 1 : 1; if (run > worst) { worst = run; word = starts[i] ?? ""; } }
  if (worst >= 3) add("bad", "Sentence beginnings", `${worst} sentences in a row start with "${word}". Start some differently.`);
  else add("good", "Sentence beginnings", "There is enough variety.");

  const linked = pct(sents.filter((x) => TRANSITION_RE.test(x)).length);
  if (total <= 200 || linked >= 30) add("good", "Linking words", "Good use of words that join ideas.");
  else add(linked >= 20 ? "ok" : "bad", "Linking words", `${linked}% of sentences use words like "because", "however" or "for example". Aim for 30%.`);

  const passive = pct(sents.filter((x) => PASSIVE_RE.test(x)).length);
  add(passive > 15 ? "bad" : passive > 10 ? "ok" : "good", "Passive voice",
    passive > 10 ? `${passive}% of sentences are passive. Write "We sold the plot", not "The plot was sold". Aim for 10% or less.` : "Mostly active sentences.");
  return out;
}

/** One light for a whole group: green above 70%, orange above 40%. */
export function overallLight(checks: SeoCheck[]): Light {
  const points = { good: 9, ok: 6, bad: 3 };
  const score = checks.length ? (checks.reduce((t, c) => t + points[c.light], 0) / (checks.length * 9)) * 100 : 0;
  return score > 70 ? "good" : score > 40 ? "ok" : "bad";
}
