import { Crown } from "lucide-react";
import { DIRECTORY_COMPANIES, type DirectoryCategory, type DirectoryCompany } from "@/lib/business-directory";
import { companyMedia } from "@/lib/company-media";
import { useCompanyPage } from "@/hooks/use-company-page";
import { CompanyBadge } from "./CompanyBadge";
import airbnb from "@/assets/covers/airbnb.jpg";
import cosy from "@/assets/covers/cosy.jpg";
import dusk from "@/assets/covers/dusk.jpg";
import estate from "@/assets/covers/estate.jpg";
import field from "@/assets/covers/field.jpg";
import keys from "@/assets/covers/keys.jpg";
import lobby from "@/assets/covers/lobby.jpg";
import lounge from "@/assets/covers/lounge.jpg";
import modern from "@/assets/covers/modern.jpg";
import office from "@/assets/covers/office.jpg";
import pool from "@/assets/covers/pool.jpg";
import rooftops from "@/assets/covers/rooftops.jpg";
import skyline from "@/assets/covers/skyline.jpg";
import villa from "@/assets/covers/villa.jpg";

// Foxwood's own illustrations, used when we have no photo from the company.
const COVERS: Record<DirectoryCategory, string[]> = {
  Homes: [modern, villa, estate],
  Land: [field, rooftops, dusk],
  Hotels: [pool, lobby, estate],
  "Short stays": [cosy, airbnb],
  "Estate agency": [office, keys, skyline, rooftops, villa, lounge, dusk, modern],
  Valuation: [keys, lounge, office],
  "Property management": [lounge, office, modern],
  "Land surveying": [field, rooftops, dusk],
  "Property law": [lobby, keys],
};

/** Each company keeps the same cover everywhere; companies of one kind take turns. */
const COVER_BY_NAME = new Map<string, string>();
const used: Partial<Record<DirectoryCategory, number>> = {};
for (const c of DIRECTORY_COMPANIES) {
  const kind = c.categories[0];
  const n = used[kind] ?? 0;
  used[kind] = n + 1;
  COVER_BY_NAME.set(c.name, COVERS[kind][n % COVERS[kind].length]);
}

/** The company's own cover photo, or an illustration when we have none. */
export const coverFor = (c: DirectoryCompany): string => companyMedia(c.name).cover ?? COVER_BY_NAME.get(c.name)!;

/** Cover photo with the Featured badge and the company's logo or initials overlapping the bottom edge. */
export function CompanyCover({ company: c }: { company: DirectoryCompany }) {
  const own = useCompanyPage(c.name)?.photos?.[0];
  return (
    <span className="relative block">
      <img src={own ?? coverFor(c)} alt="" width={640} height={288} loading="lazy" decoding="async" className="h-28 w-full object-cover" />
      {(c.staffSelected || c.sponsored) && (
        <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-slate-900 shadow-sm">
          <Crown className="h-3 w-3" /> {c.sponsoredRank ? `#${c.sponsoredRank} Sponsored` : c.sponsored ? "Sponsored" : "Featured"}
        </span>
      )}
      <span className="absolute -bottom-6 left-4 rounded-2xl bg-card p-1 shadow-sm">
        <CompanyBadge company={c} className="h-14 w-14 text-lg" />
      </span>
    </span>
  );
}
