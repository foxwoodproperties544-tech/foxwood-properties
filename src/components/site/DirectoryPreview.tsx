import { Link } from "@tanstack/react-router";
import { useCompanyPage } from "@/hooks/use-company-page";
import { VerifiedTick } from "@/components/site/VerifiedBadge";
import { useState } from "react";
import { ArrowRight, Crown, MapPin, Sparkles, Trophy } from "lucide-react";
import { CompanyBadge } from "./CompanyBadge";
import { CompanyCover } from "./CompanyCover";
import { useDirectory } from "@/hooks/use-directory";
import { POSITIONS } from "@/lib/company-positions";
import { companySlug, type DirectoryCategory } from "@/lib/business-directory";

interface DirectoryPreviewProps {
  title: string;
  subtitle?: string;
  /** Show only companies offering at least one of these services. Omit for all. */
  categories?: DirectoryCategory[];
  /** Companies shown before the "Show all" button. */
  initial?: number;
  /** Set when shown inside another column, so it uses that column's width. */
  embedded?: boolean;
  /** Show the paid "Top companies" row. It stays hidden until a company has paid. */
  showSponsored?: boolean;
  /** Company to leave out, such as the one whose page this is on. */
  exclude?: string;
  className?: string;
}

/** Short company cards linking to the full directory. */
export function DirectoryPreview({ title, subtitle, categories, initial = 7, embedded = false, showSponsored = false, exclude, className = "" }: DirectoryPreviewProps) {
  const [all, setAll] = useState(false);
  const { companies: ordered, top, note } = useDirectory();
  const companies = ordered.filter(
    (c) => c.name !== exclude && (!categories || c.categories.some((x) => categories.includes(x))),
  );
  if (companies.length === 0) return null;
  const shown = all ? companies : companies.slice(0, initial);
  const service = categories?.length === 1 ? categories[0] : undefined;

  return (
    <section className={`${embedded ? "" : "container-page"} ${className}`} data-testid="directory-preview">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-secondary">Services directory</span>
          <h2 className="mt-1 text-2xl font-bold md:text-3xl">{title}</h2>
          {subtitle && <p className="mt-2 max-w-2xl text-muted-foreground">{subtitle}</p>}
        </div>
        <Link to="/directory" search={service ? { service } : {}} className="btn-ghost">
          Open directory <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <ul className={`mt-6 grid gap-4 sm:grid-cols-2 ${embedded ? "" : "lg:grid-cols-3 xl:grid-cols-4"}`}>
        {shown.map((c) => (
          <li key={c.name}>
            <Link
              to="/directory/$slug"
              params={{ slug: companySlug(c.name) }}
              className={`group flex h-full flex-col overflow-hidden rounded-2xl border bg-card transition hover:-translate-y-0.5 hover:shadow-soft ${c.staffSelected || c.sponsored ? "border-amber-300" : "border-border hover:border-primary/50"}`}
            >
              <CompanyCover company={c} />
              <span className="flex flex-1 flex-col p-4 pt-9">
                <span className="block font-semibold leading-snug group-hover:text-primary">{c.name}<CompanyTick name={c.name} /></span>
                <span className="mt-1 line-clamp-2 text-xs text-muted-foreground">{c.services}</span>
                <span className="mt-auto flex items-center justify-between gap-2 pt-3 text-xs">
                  <span className="flex min-w-0 items-center gap-1 text-muted-foreground">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" />
                    <span className="truncate">{c.categories[0]} · {c.county}</span>
                  </span>
                  {(c.sponsored || c.staffSelected) && (
                    <span className="shrink-0 font-semibold text-amber-800">{c.sponsored ? "Sponsored" : "Staff selected"}</span>
                  )}
                </span>
              </span>
            </Link>
          </li>
        ))}
        <li>
          <Link
            to="/dashboard/company-page"
            className="flex h-full min-h-56 flex-col rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50 p-4 transition hover:shadow-soft"
          >
            <Crown className="mx-auto mt-8 h-9 w-9 text-amber-600" />
            <span className="mt-auto grid h-11 w-11 place-items-center rounded-xl bg-primary-soft text-primary"><Sparkles className="h-5 w-5" /></span>
            <span className="mt-3 block font-semibold text-slate-900">Featured slot available</span>
            <span className="mt-1 block text-xs text-slate-600">Promote your property business here, from KSh {POSITIONS.featured.price.toLocaleString()} a month.</span>
            <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-primary">Get featured <ArrowRight className="h-4 w-4" /></span>
          </Link>
        </li>
      </ul>

      {companies.length > shown.length && (
        <button type="button" onClick={() => setAll(true)} className="btn-ghost mt-5">
          Show all {companies.length} companies
        </button>
      )}

      {showSponsored && top.length > 0 && (
        <div className="mt-10">
          <div className="flex items-center justify-between gap-3">
            <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-amber-800">
              <Trophy className="h-4 w-4" /> Top companies · Sponsored
            </h3>
            <Link to="/dashboard/company-page" className="inline-flex items-center gap-1 text-sm font-semibold text-primary">
              Claim a spot <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <ul className="mt-5 grid gap-4 md:grid-cols-3">
            {top.map((c) => (
              <li key={c.name} className="relative">
                <span className="absolute -top-2.5 left-3 rounded-full bg-amber-400 px-2.5 py-0.5 text-xs font-bold text-slate-900">#{c.sponsoredRank}</span>
                <Link to="/directory/$slug" params={{ slug: companySlug(c.name) }} className="flex h-full items-center gap-3 rounded-2xl border border-amber-300 bg-card p-4 pt-5 hover:shadow-soft">
                  <CompanyBadge company={c} className="h-12 w-12 text-base" />
                  <span className="min-w-0">
                    <span className="block font-semibold leading-snug">{c.name}</span>
                    <span className="block text-xs text-muted-foreground">{c.categories[0]} · {c.county}</span>
                    <span className="block text-xs font-bold uppercase text-amber-800">Sponsored</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="mt-4 text-xs text-muted-foreground">
        {note} Logos and company photos belong to the companies shown. Where we have no company photo, the cover is an illustration. We have not checked their licences.
      </p>
    </section>
  );
}

/** Verified tick after a company's name, when Foxwood staff have checked it. */
function CompanyTick({ name }: { name: string }) {
  const row = useCompanyPage(name);
  return row?.verified ? <VerifiedTick what="company" showLabel={false} className="ml-1 !px-1" /> : null;
}
