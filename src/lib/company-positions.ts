import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { companySlug, type DirectoryCompany } from "./business-directory";

export const POSITION_KINDS = ["top1", "top2", "top3", "featured"] as const;
export type PositionKind = (typeof POSITION_KINDS)[number];

/** Paid positions in the directory, in KSh for one month. Change prices here. */
export const POSITIONS: Record<PositionKind, { name: string; price: number; blurb: string }> = {
  top1: { name: "Position 1", price: 2000, blurb: "First of all companies, and first in the Top companies row on the home page." },
  top2: { name: "Position 2", price: 1500, blurb: "Second of all companies, and in the Top companies row on the home page." },
  top3: { name: "Position 3", price: 1000, blurb: "Third of all companies, and in the Top companies row on the home page." },
  featured: { name: "Featured company", price: 500, blurb: "Shown right after the top three, with a gold badge." },
};

export const positionMarker = (kind: PositionKind) => `company_${kind}`;
export const positionFromMarker = (tier?: string | null): PositionKind | undefined =>
  POSITION_KINDS.find((k) => positionMarker(k) === tier);

export const companyPositionsQuery = queryOptions({
  queryKey: ["company-positions"],
  staleTime: 5 * 60_000,
  queryFn: async () => {
    const { data, error } = await supabase.rpc("company_positions_now");
    if (error) throw error;
    return data ?? [];
  },
});

/** The directory in the order visitors see it: positions 1 to 3, paid featured companies, then everyone else as before. */
export function orderCompanies(companies: DirectoryCompany[], held: { slug: string; kind: string }[]): DirectoryCompany[] {
  if (!held.length) return companies;
  const weight = (c: DirectoryCompany) => c.sponsoredRank ?? (c.sponsored ? 4 : 5);
  return companies
    .map((c) => {
      const slug = companySlug(c.name);
      const mine = held.filter((h) => h.slug === slug).map((h) => h.kind).sort();
      const rank = ([1, 2, 3] as const).find((n) => mine.includes(`top${n}`));
      return mine.length ? { ...c, sponsoredRank: rank, sponsored: true } : c;
    })
    .sort((a, b) => weight(a) - weight(b));
}

/** Tells visitors how the companies were ordered. Paid positions must always be declared. */
export const positionNote = (anyPaid: boolean) => anyPaid
  ? "Companies marked Sponsored paid for their position. Other featured companies were chosen by Foxwood staff and did not pay."
  : "Featured companies were chosen by Foxwood staff and nobody has paid for a position.";
