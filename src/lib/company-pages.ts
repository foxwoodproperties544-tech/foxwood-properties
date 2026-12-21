import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { DIRECTORY_COMPANIES, companySlug, type DirectoryCompany } from "./business-directory";
import { companyMedia } from "./company-media";

/** What a company (or Foxwood staff) has changed on its directory page. Empty fields fall back to the directory. */
export interface CompanyPageRow {
  slug: string;
  company: string;
  owner_id: string | null;
  about: string | null;
  services: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  address: string | null;
  logo_url: string | null;
  photos: string[];
  /** Set by Foxwood staff after checking the company's papers. */
  verified?: boolean;
}

export const MAX_COMPANY_PHOTOS = 5;
/** KSh for one month of managing a company page. The database uses the same figure in record_company_payment(). */
export const COMPANY_PAGE_PRICE = 3000;
/** Marks these payments in mpesa_transactions.tier. */
export const COMPANY_PAGE_MARKER = "company_page";

export const companyPagesQuery = queryOptions({
  queryKey: ["company-pages"],
  staleTime: 5 * 60_000,
  queryFn: async (): Promise<CompanyPageRow[]> => {
    const { data, error } = await supabase
      .from("company_pages")
      .select("slug, company, owner_id, about, services, phone, email, website, address, logo_url, photos, verified");
    if (error) throw error;
    return (data ?? []) as CompanyPageRow[];
  },
});

/** The directory entry with the company's own changes on top. */
export function withPage(c: DirectoryCompany, row?: CompanyPageRow): DirectoryCompany {
  if (!row) return c;
  return {
    ...c,
    services: row.services || c.services,
    phone: row.phone || c.phone,
    email: row.email || c.email,
    website: row.website || c.website,
    address: row.address || c.address,
  };
}

/** Logo, cover and photos: the company's own uploads first, then the ones we already had. */
export function mediaFor(name: string, row?: CompanyPageRow) {
  const base = companyMedia(name);
  const photos = row?.photos?.length ? row.photos : base.photos;
  return { logo: row?.logo_url || base.logo, cover: row?.photos?.[0] ?? base.cover, photos };
}

export const COMPANY_OPTIONS = DIRECTORY_COMPANIES
  .map((c) => ({ slug: companySlug(c.name), name: c.name }))
  .sort((a, b) => a.name.localeCompare(b.name));

/** Shrinks a picture in the browser so it loads fast, then stores it in the company's folder. */
export async function uploadCompanyImage(slug: string, file: File, kind: "logo" | "photo"): Promise<string> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("Please choose a JPG, PNG or WebP picture.");
  if (file.size > 20 * 1024 * 1024) throw new Error("That picture is too large. Please choose one under 20 MB.");
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error("We could not open that picture. Please try another one."); });
  const limit = kind === "logo" ? 512 : 1600;
  const scale = Math.min(1, limit / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  if (kind === "logo") {
    // Logos are shown in a square: centre them on white so nothing is cut off.
    canvas.width = canvas.height = Math.max(w, h);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
  } else {
    canvas.width = w;
    canvas.height = h;
    ctx.drawImage(bitmap, 0, 0, w, h);
  }
  const type = kind === "logo" ? "image/png" : "image/jpeg";
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.85));
  if (!blob) throw new Error("We could not read that picture. Please try another one.");
  const path = `${slug}/${kind}-${crypto.randomUUID()}.${kind === "logo" ? "png" : "jpg"}`;
  const { error } = await supabase.storage.from("company-media").upload(path, blob, { contentType: type, cacheControl: "31536000" });
  if (error) throw error;
  return supabase.storage.from("company-media").getPublicUrl(path).data.publicUrl;
}

/** Removes a stored picture that is no longer used. A failure only leaves an unused file behind. */
export function removeCompanyImage(url: string) {
  const path = url.split("/company-media/")[1];
  if (path) supabase.storage.from("company-media").remove([path]).then(() => {}, () => {});
}
