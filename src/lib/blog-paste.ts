/**
 * Turns a finished article pasted from Word, Google Docs, ChatGPT, a website or plain text
 * into the format the blog uses: ## headings, ### smaller headings, paragraphs, lists and tables.
 */
export type PastedArticle = {
  title: string;
  content: string;
  /** "Meta description: ..." style lines that writers leave around an article. */
  extras: { seo_title?: string; seo_description?: string; slug?: string; keyphrase?: string };
  headings: number;
  paragraphs: number;
  /** Photos cannot be carried over by a paste. */
  photosLeftOut: number;
};

type Block =
  | { kind: "heading"; level: number; text: string; guessed?: boolean; title?: boolean }
  | { kind: "text"; text: string }
  | { kind: "item"; text: string; ordered: boolean }
  | { kind: "raw"; text: string };

const count = (s: string) => s.split(/\s+/).filter(Boolean).length;
const strip = (s: string) => s.replace(/\*+/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").trim();
const tidy = (s: string) => s.replace(/[\u00a0\u2007\u202f]/g, " ").replace(/[\u200b\u200c\u200d\ufeff]/g, "").replace(/[ \t\r\n]+/g, " ");
const BULLET = /^\s*[•●▪◦‣·○■□➢➤✓✔–—*-]\s+/;
const NUMBER = /^\s*(\d{1,2})[.)]\s+/;

/** A short line on its own, without a full stop, reads as a heading. */
function looksLikeHeading(raw: string): boolean {
  const s = strip(raw);
  return s.length >= 3 && s.length <= 90 && count(s) <= 14 && /^[\p{Lu}\d"“'‘]/u.test(s) && !/[.,;:!]["”']?$/.test(s) && !/^https?:/i.test(s);
}

/* ---------- web page / Word / Google Docs ---------- */

function inlineText(node: Node, photos: { n: number }): string {
  let out = "";
  node.childNodes.forEach((c) => {
    if (c.nodeType === 3) { out += tidy(c.textContent ?? ""); return; }
    if (c.nodeType !== 1) return;
    const el = c as HTMLElement;
    const tag = el.tagName.toLowerCase();
    if (/^(style|script|svg|button|noscript|head|meta|title|input)$/.test(tag)) return;
    if (tag === "img") { photos.n++; return; }
    if (tag === "br") { out += "\n"; return; }
    const style = (el.getAttribute("style") ?? "").toLowerCase();
    if (/mso-list:\s*ignore/.test(style)) return;
    const inner = inlineText(el, photos);
    if (!inner.trim()) { out += inner; return; }
    const weight = /font-weight:\s*(\w+)/.exec(style)?.[1];
    const bold = weight ? weight === "bold" || Number(weight) >= 600 : tag === "b" || tag === "strong";
    const italic = /font-style:\s*italic/.test(style) || ((tag === "i" || tag === "em") && !/font-style:\s*normal/.test(style));
    const lead = /^\s*/.exec(inner)![0], tail = /\s*$/.exec(inner)![0];
    let core = inner.trim();
    if (tag === "a") {
      const href = el.getAttribute("href") ?? "";
      if (/^(https?:|mailto:|tel:)/i.test(href)) core = `[${core.replace(/[[\]\n]/g, "")}](${href.replace(/\s/g, "%20").replace(/\(/g, "%28").replace(/\)/g, "%29")})`;
    }
    if (italic && !core.includes("*")) core = `*${core}*`;
    if (bold && !core.includes("**")) core = core.startsWith("*") ? core : `**${core}**`;
    out += lead + core + tail;
  });
  return out;
}

const cleanInline = (s: string) => s.replace(/\*\*(\s*)\*\*/g, "$1").replace(/[ \t]+/g, " ").trim();
const BLOCK_TAGS = "p,div,h1,h2,h3,h4,h5,h6,ul,ol,li,table,blockquote,pre,section,article,main,header,footer,hr";

function htmlBlocks(html: string, photos: { n: number }): Block[] {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const out: Block[] = [];

  const paragraph = (el: Element) => {
    const raw = inlineText(el, photos);
    // Two line breaks inside one block are really two paragraphs.
    for (const part of raw.split(/\n\s*\n/)) {
      const text = cleanInline(part.replace(/\n/g, " "));
      if (!strip(text)) continue;
      const style = (el.getAttribute("style") ?? "").toLowerCase();
      const cls = el.getAttribute("class") ?? "";
      if (/mso-list:\s*l\d/.test(style) || /MsoList(Paragraph|Bullet|Number)/.test(cls)) {
        const marker = Array.from(el.querySelectorAll("[style]")).find((x) => /mso-list:\s*ignore/i.test(x.getAttribute("style") ?? ""))?.textContent ?? "";
        const ordered = /^\s*\(?[0-9a-z]{1,3}[.)]/i.test(marker);
        if (marker || /MsoList(Bullet|Number)/.test(cls)) { out.push({ kind: "item", ordered: ordered || /MsoListNumber/.test(cls), text }); continue; }
      }
      if (/MsoTitle/.test(cls)) { out.push({ kind: "heading", level: 1, text: strip(text), title: true }); continue; }
      if (BULLET.test(text) && !text.startsWith("*")) { out.push({ kind: "item", ordered: false, text: text.replace(BULLET, "") }); continue; }
      const allBold = /^\*\*[^*]+\*\*:?$/.test(text);
      if (allBold && looksLikeHeading(text.replace(/:$/, ""))) out.push({ kind: "heading", level: 9, text: strip(text), guessed: true });
      else out.push({ kind: "text", text });
    }
  };

  const list = (el: Element) => {
    const ordered = el.tagName === "OL";
    for (const li of Array.from(el.children)) {
      if (/^(UL|OL)$/.test(li.tagName)) { list(li); continue; }
      const copy = li.cloneNode(true) as Element;
      copy.querySelectorAll("ul,ol").forEach((x) => x.remove());
      // One list item holding a real heading is a numbered section, not a list.
      const h = copy.querySelector("h1,h2,h3,h4,h5,h6");
      if (h) walk(copy);
      else { const text = cleanInline(inlineText(copy, photos).replace(/\n/g, " ")); if (strip(text)) out.push({ kind: "item", ordered, text }); }
      Array.from(li.children).filter((x) => /^(UL|OL)$/.test(x.tagName)).forEach(list);
    }
  };

  const table = (el: Element) => {
    const rows = Array.from(el.querySelectorAll("tr")).map((tr) =>
      Array.from(tr.children).map((c) => cleanInline(inlineText(c, photos).replace(/\n/g, " ")).replace(/\|/g, "/") || " "));
    const width = Math.max(0, ...rows.map((r) => r.length));
    if (!width) return;
    // A one-column table is only used for layout.
    if (width === 1) { el.querySelectorAll("td,th").forEach((c) => walk(c)); return; }
    const line = (r: string[]) => `| ${Array.from({ length: width }, (_, i) => r[i] ?? " ").join(" | ")} |`;
    out.push({ kind: "raw", text: [line(rows[0].map(strip)), `|${" --- |".repeat(width)}`, ...rows.slice(1).map(line)].join("\n") });
  };

  function walk(root: Node) {
    let loose: Node[] = [];
    const flush = () => {
      if (!loose.length) return;
      const p = doc.createElement("p");
      loose.forEach((x) => p.appendChild(x.cloneNode(true)));
      loose = [];
      paragraph(p);
    };
    root.childNodes.forEach((c) => {
      if (c.nodeType !== 1) { if (c.nodeType === 3) loose.push(c); return; }
      const el = c as Element;
      const tag = el.tagName.toLowerCase();
      if (/^(style|script|head|meta|noscript|svg)$/.test(tag)) return;
      if (!el.matches(BLOCK_TAGS) && !el.querySelector(BLOCK_TAGS)) { loose.push(el); return; }
      flush();
      if (/^h[1-6]$/.test(tag)) {
        const text = strip(cleanInline(inlineText(el, photos).replace(/\n/g, " ")));
        if (text) out.push({ kind: "heading", level: Number(tag[1]), text });
      } else if (tag === "ul" || tag === "ol") list(el);
      else if (tag === "table") table(el);
      else if (tag === "blockquote") {
        const text = cleanInline(inlineText(el, photos).replace(/\n/g, " "));
        if (strip(text)) out.push({ kind: "raw", text: `> ${text}` });
      } else if (tag === "hr") { /* headings already separate the parts */ }
      else if (el.querySelector(BLOCK_TAGS)) walk(el);
      else paragraph(el);
    });
    flush();
  }
  walk(doc.body);
  return out;
}

/* ---------- plain text ---------- */

function markdownBlocks(text: string): Block[] {
  const out: Block[] = [];
  let para: string[] = [];
  let raw: string[] = [];
  let callout = false;
  const flush = () => {
    if (raw.length) out.push({ kind: "raw", text: raw.join("\n") });
    if (para.length) out.push({ kind: "text", text: para.join(" ") });
    raw = []; para = [];
  };
  for (const line of text.split("\n")) {
    const t = line.trim();
    if (callout) { raw.push(line); if (t === ":::") { callout = false; flush(); } continue; }
    if (/^:::(tip|warning|note)$/.test(t)) { flush(); callout = true; raw.push(t); continue; }
    if (!t || /^(-{3,}|\*{3,}|_{3,})$/.test(t)) { flush(); continue; }
    const h = /^(#{1,6})\s+(.+?)\s*#*$/.exec(t);
    if (h) { flush(); out.push({ kind: "heading", level: h[1].length, text: strip(h[2]) }); continue; }
    if (/^(\||>)/.test(t)) { if (para.length || (raw.length && raw[0][0] !== t[0])) flush(); raw.push(t); continue; }
    if (raw.length) flush();
    if (BULLET.test(line) || NUMBER.test(line)) {
      flush();
      out.push({ kind: "item", ordered: NUMBER.test(line), text: line.replace(BULLET, "").replace(NUMBER, "").trim() });
      continue;
    }
    para.push(t.replace(/__([^_]+)__/g, "**$1**"));
  }
  flush();
  return out;
}

function plainBlocks(text: string): Block[] {
  const lines = text.split("\n").map((l) => tidy(l).trimEnd());
  // Join lines that were only broken to fit a page (PDFs and emails do this).
  const joined: string[] = [];
  for (const l of lines) {
    const prev = joined[joined.length - 1];
    if (prev && l.trim() && prev.length >= 45 && !/[.!?:]["”']?$/.test(prev) && /^[\p{Ll}(&]/u.test(l.trim())) joined[joined.length - 1] = `${prev} ${l.trim()}`;
    else joined.push(l.trim());
  }
  const rows = joined.filter(Boolean);
  const label = (r: string) => EXTRA.some(([re]) => re.test(strip(r).split(":")[0].trim()) && r.includes(":"));
  const heading = rows.map((r) => !BULLET.test(r) && !label(r) && looksLikeHeading(r));
  const out: Block[] = [];
  rows.forEach((r, i) => {
    if (BULLET.test(r)) { out.push({ kind: "item", ordered: false, text: r.replace(BULLET, "") }); return; }
    const num = NUMBER.exec(r);
    const next = rows[i + 1];
    // Three short lines in a row are a list of short items, not headings.
    const run = (heading[i - 1] && heading[i + 1]) || (heading[i + 1] && heading[i + 2]) || (heading[i - 1] && heading[i - 2]);
    const numberedList = num && ((next && NUMBER.test(next)) || (i > 0 && NUMBER.test(rows[i - 1])));
    if (heading[i] && next && !numberedList && (i === 0 || label(rows[i - 1]) || !run)) { out.push({ kind: "heading", level: 9, text: strip(r), guessed: true }); return; }
    if (num && (numberedList || !heading[i])) { out.push({ kind: "item", ordered: true, text: r.replace(NUMBER, "") }); return; }
    out.push({ kind: "text", text: r });
  });
  return out;
}

/* ---------- putting it together ---------- */

const EXTRA: [RegExp, keyof PastedArticle["extras"]][] = [
  [/^(?:meta|seo)[ -]title$/i, "seo_title"],
  [/^(?:meta|seo)[ -]description$/i, "seo_description"],
  [/^(?:url |seo )?slug$|^url$/i, "slug"],
  [/^(?:(?:focus|primary|main|target) )?key(?:phrase|word)$/i, "keyphrase"],
];

function pullExtras(blocks: Block[]): { blocks: Block[]; extras: PastedArticle["extras"]; title: string } {
  const extras: PastedArticle["extras"] = {};
  let title = "";
  const kept = blocks.filter((b, i) => {
    if (b.kind === "raw") return true;
    const m = /^([^:]{3,30}):\s*(.+)$/.exec(strip(b.text));
    if (!m) return true;
    if (i < 6 && !title && /^(?:blog |article |post )?(?:title|h1)$/i.test(m[1].trim())) { title = m[2].trim(); return false; }
    const key = EXTRA.find(([re]) => re.test(m[1].trim()))?.[1];
    if (!key || extras[key]) return true;
    extras[key] = m[2].trim();
    return false;
  });
  return { blocks: kept, extras, title };
}

/** Section headings become ##, everything under them ###. */
function setLevels(blocks: Block[]): void {
  const real = blocks.filter((b): b is Extract<Block, { kind: "heading" }> => b.kind === "heading" && !b.guessed);
  const guessed = blocks.filter((b): b is Extract<Block, { kind: "heading" }> => b.kind === "heading" && !!b.guessed);
  const top = Math.min(...real.map((h) => h.level));
  for (const h of real) h.level = h.level === top ? 2 : 3;
  if (real.length) { guessed.forEach((h) => { h.level = 3; }); return; }
  // Guessed headings: a numbered set that starts under another heading belongs to it.
  let under = false;
  guessed.forEach((h, i) => {
    const n = Number(NUMBER.exec(h.text)?.[1] ?? 0);
    if (n === 1) under = i > 0 && !NUMBER.test(guessed[i - 1].text) && blocks.indexOf(guessed[i - 1]) === blocks.indexOf(h) - 1
      || (i > 0 && !NUMBER.test(guessed[i - 1].text) && /\d/.test(guessed[i - 1].text));
    h.level = n && under ? 3 : 2;
  });
}

function toMarkdown(blocks: Block[]): string {
  let out = "";
  let n = 0;
  blocks.forEach((b, i) => {
    const prev = blocks[i - 1];
    const sameList = b.kind === "item" && prev?.kind === "item" && prev.ordered === b.ordered;
    n = b.kind === "item" && b.ordered ? (sameList ? n + 1 : 1) : 0;
    const line = b.kind === "heading" ? `${"#".repeat(b.level)} ${b.text}`
      : b.kind === "item" ? `${b.ordered ? `${n}.` : "-"} ${b.text}` : b.text;
    out += (i === 0 ? "" : sameList ? "\n" : "\n\n") + line;
  });
  return out;
}

/** wholeArticle: also look for the title and for "Meta description:" style lines. */
export function readPaste(html: string, plain: string, wholeArticle: boolean): PastedArticle {
  const photos = { n: 0 };
  let text = plain.replace(/\r\n?/g, "\n").replace(/[\u200b\ufeff]/g, "").trim();
  text = text.replace(/^```(?:markdown|md)?\n([\s\S]*?)\n```$/, "$1");
  const isMarkdown = /^#{1,6}\s+\S/m.test(text);
  let blocks = isMarkdown ? markdownBlocks(text) : [];
  if (!isMarkdown && html) {
    blocks = htmlBlocks(html, photos);
    // Some programs copy every line as plain text dressed as HTML: read those as plain text.
    if (blocks.length && !blocks.some((b) => b.kind !== "text")) {
      const rich = blocks.some((b) => /\*|\]\(/.test((b as { text: string }).text));
      if (!rich) blocks = [];
    }
  }
  if (!blocks.length) blocks = plainBlocks(text);

  let title = "";
  let extras: PastedArticle["extras"] = {};
  if (wholeArticle) {
    const pulled = pullExtras(blocks);
    blocks = pulled.blocks; extras = pulled.extras; title = pulled.title;
    const first = blocks[0];
    if (first?.kind === "heading") {
      const others = blocks.slice(1).filter((b) => b.kind === "heading") as Extract<Block, { kind: "heading" }>[];
      const isTitle = first.title || strip(first.text).toLowerCase() === title.toLowerCase()
        || (!title && !/^(\d+[.)]\s*)?(introduction|intro|overview|summary)$/i.test(first.text)
          && (first.level === 1 || (first.guessed && others.every((h) => h.guessed)) || (others.length > 0 && others.every((h) => h.level > first.level))));
      if (isTitle) { title = title || first.text; blocks = blocks.slice(1); }
    }
  }
  setLevels(blocks);
  return {
    title, extras, content: toMarkdown(blocks), photosLeftOut: photos.n,
    headings: blocks.filter((b) => b.kind === "heading").length,
    paragraphs: blocks.filter((b) => b.kind === "text").length,
  };
}

/** Small pieces (a word, a link, one sentence) are left to the normal paste. */
export function isArticlePaste(html: string, plain: string): boolean {
  return /\n/.test(plain.trim()) || (/<(h[1-6]|li|table)\b/i.test(html) && plain.trim().length > 80);
}
