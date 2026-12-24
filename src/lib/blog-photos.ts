import { supabase } from "@/integrations/supabase/client";
import { blogSlug } from "@/lib/blog-seo";

/** A photo inside an article is written as ![description|caption](address). */
export type ArticlePhoto = { index: number; alt: string; caption: string; url: string };
const PHOTO = /!\[([^\]]*)\]\(([^)\s]+)\)/g;
const LEFTOVER = "describe this photo";

export function articlePhotos(md: string): ArticlePhoto[] {
  return [...md.matchAll(PHOTO)].map((m, index) => {
    const [alt = "", caption = ""] = m[1].split("|");
    return { index, alt: alt.trim() === LEFTOVER ? "" : alt, caption, url: m[2] };
  });
}

/** Characters that would break the photo code are swapped for safe ones. */
const safe = (s: string) => s.replace(/[\r\n|]+/g, " ").replace(/\[/g, "(").replace(/\]/g, ")").replace(/\*/g, "");

export function photoCode(alt: string, caption: string, url: string): string {
  return `![${safe(alt)}${caption ? `|${safe(caption)}` : ""}](${url})`;
}

export function changePhoto(md: string, index: number, alt: string, caption: string): string {
  let i = -1;
  return md.replace(PHOTO, (all, _text, url) => (++i === index ? photoCode(alt, caption, url) : all));
}

export function removePhoto(md: string, index: number): string {
  let i = -1;
  return md.replace(PHOTO, (all) => (++i === index ? "" : all)).replace(/\n{3,}/g, "\n\n").trim();
}

/** Puts a photo on its own line, after the line the cursor is on. */
export function insertPhoto(md: string, at: number, code: string): string {
  const end = md.indexOf("\n", Math.min(at, md.length));
  const cut = end === -1 ? md.length : end;
  return [md.slice(0, cut).trimEnd(), code, md.slice(cut).trimStart()].filter(Boolean).join("\n\n");
}

/** Shrinks the picture so pages load fast, stores it in the writer's own folder and returns its address. */
export async function uploadBlogPhoto(file: File): Promise<string> {
  if (/hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name)) throw new Error("iPhone HEIC photos cannot be used. Please save the photo as JPG first.");
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("Please choose a JPG, PNG or WebP photo.");
  if (file.size > 20 * 1024 * 1024) throw new Error("That photo is too large. Please choose one under 20 MB.");
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error("Please sign in again, then add the photo.");

  const bitmap = await createImageBitmap(file).catch(() => { throw new Error("We could not open that photo. Please try another one."); });
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // see-through parts of a PNG become white, not black
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.85));
  if (!blob) throw new Error("We could not read that photo. Please try another one.");

  const name = blogSlug(file.name.replace(/\.[^.]+$/, "")).slice(0, 50).replace(/-+$/, "") || "photo";
  const path = `${data.user.id}/${name}-${Date.now().toString(36)}.jpg`;
  const { error } = await supabase.storage.from("blog-images").upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
  if (error) throw new Error(`The photo was not saved: ${error.message}`);
  return `/blog-photo/${path}`;
}
