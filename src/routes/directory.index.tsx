import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { fallback, zodValidator } from "@tanstack/zod-adapter";
import { ArrowRight, BadgeCheck, Globe, Info, Mail, MapPin, Phone, Search } from "lucide-react";
import { CompanyCover } from "@/components/site/CompanyCover";
import { PageHero } from "@/components/site/PageHero";
import { Input } from "@/components/ui/input";
import heroAbout from "@/assets/hero-about.jpg";
import { absoluteUrl } from "@/lib/site-url";
import { useCompanyPage } from "@/hooks/use-company-page";
import { VerifiedTick } from "@/components/site/VerifiedBadge";
import { withPage } from "@/lib/company-pages";
import { useDirectory } from "@/hooks/use-directory";
import { trackCompanyClick } from "@/lib/company-clicks";
import {
  DIRECTORY_CATEGORIES,
  DIRECTORY_CHECKED_ON,
  companySlug,
  type DirectoryCategory,
  type DirectoryCompany,
} from "@/lib/business-directory";

const TITLE = "Property Services Directory Kenya | Foxwood Properties";
const DESC =
  "Find homes, land, hotels, short stays, estate agencies, surveyors, valuers and property lawyers in Kenya.";
const OG = absoluteUrl(heroAbout);
const CANON = "https://www.foxwoodproperties.co.ke/directory";
const EMAIL = "info@foxwoodproperties.co.ke";

const searchSchema = z.object({
  q: fallback(z.string().max(120).optional(), undefined),
  service: fallback(z.enum(DIRECTORY_CATEGORIES).optional(), undefined),
});

export const Route = createFileRoute("/directory/")({
  validateSearch: zodValidator(searchSchema),
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESC },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESC },
      { property: "og:type", content: "website" },
      { property: "og:url", content: CANON },
      { property: "og:image", content: OG },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image", content: OG },
    ],
    links: [{ rel: "canonical", href: CANON }],
  }),
  component: Directory,
});

function Directory() {
  const search = Route.useSearch();
  const { companies, note } = useDirectory();
  const [q, setQ] = useState(search.q ?? "");
  const [category, setCategory] = useState<DirectoryCategory | "All">(search.service ?? "All");
  useEffect(() => {
    setQ(search.q ?? "");
    setCategory(search.service ?? "All");
  }, [search.q, search.service]);

  const results = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return companies.filter(
      (c) =>
        (category === "All" || c.categories.includes(category)) &&
        (!needle || `${c.name} ${c.services} ${c.address} ${c.county}`.toLowerCase().includes(needle)),
    );
  }, [q, category, companies]);

  return (
    <>
      <PageHero
        image={heroAbout}
        size="sm"
        eyebrow="Directory"
        title="Property services directory"
        subtitle="Homes, land, hotels, short stays, estate agencies, surveyors, valuers and property lawyers in Kenya."
      />

      <section className="container-page pt-8">
        <div className="flex items-start gap-3 rounded-2xl border border-border bg-primary-soft p-4 text-sm">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
          <p>
            {note} Logos and company photos belong to the companies shown. Where we have no company photo, the
            cover is an illustration. We have not checked their licences, so please confirm a company's licence with its regulator before you pay anyone. Details were last
            checked on {DIRECTORY_CHECKED_ON}.
          </p>
        </div>

        <div className="relative mt-6 max-w-xl">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Search companies"
            placeholder="Search a company, service or town"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="h-11 pl-9"
          />
        </div>
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Filter by service">
          {(["All", ...DIRECTORY_CATEGORIES] as const).map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={category === c}
              onClick={() => setCategory(c)}
              className={`rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
                category === c
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card hover:border-primary/50"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
        <p className="mt-4 text-sm text-muted-foreground" aria-live="polite">
          {results.length} {results.length === 1 ? "company" : "companies"}
        </p>
      </section>

      <section className="container-page py-6">
        {results.length === 0 ? (
          <p className="rounded-2xl border border-border bg-card p-8 text-center text-muted-foreground">
            No company matches your search. Try another service or town.
          </p>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {results.map((c) => (
              <CompanyCard key={c.name} company={c} />
            ))}
          </ul>
        )}
      </section>

      <section className="container-page pb-14">
        <div className="rounded-2xl border border-border bg-card p-6">
          <h2 className="text-xl font-bold">Is your company listed here?</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Open your company and press <strong>Claim this business</strong>. We check that you represent the company. You can then manage your own page
            (logo, photos, contacts and description) for KSh 3,000 a month, see how many people visit it, and pay to appear first. Correcting a mistake or removing your listing is always free: email{" "}
            <a href={`mailto:${EMAIL}`} className="font-semibold text-primary hover:underline">
              {EMAIL}
            </a>
            .
          </p>
        </div>
      </section>
    </>
  );
}

function CompanyCard({ company }: { company: DirectoryCompany }) {
  const row = useCompanyPage(company.name);
  const c = withPage(company, row);
  const page = { to: "/directory/$slug", params: { slug: companySlug(c.name) } } as const;
  return (
    <li className={`flex flex-col overflow-hidden rounded-2xl border bg-card ${c.staffSelected || c.sponsored ? "border-amber-300" : "border-border"}`}>
      <Link {...page} tabIndex={-1} aria-hidden="true"><CompanyCover company={c} /></Link>
      <div className="flex flex-1 flex-col p-5 pt-10">
      <h2 className="font-semibold leading-snug"><Link {...page} className="hover:text-primary">{c.name}</Link>{row?.verified && <VerifiedTick what="company" className="ml-1.5" />}</h2>
      <p className="mt-0.5 text-sm text-muted-foreground">{c.services}</p>

      <ul className="mt-4 space-y-2 text-sm">
        <li className="flex items-start gap-2">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <span>{c.address}</span>
        </li>
        {c.phone && (
          <li className="flex items-center gap-2">
            <Phone className="h-4 w-4 shrink-0 text-primary" />
            <a href={`tel:${c.phone.replace(/\s/g, "")}`} onClick={() => trackCompanyClick(c.name, "call")} className="hover:text-primary">{c.phone}</a>
          </li>
        )}
        {c.email && (
          <li className="flex items-center gap-2">
            <Mail className="h-4 w-4 shrink-0 text-primary" />
            <a href={`mailto:${c.email}`} onClick={() => trackCompanyClick(c.name, "email")} className="min-w-0 break-all hover:text-primary">{c.email}</a>
          </li>
        )}
        {c.website && (
          <li className="flex items-center gap-2">
            <Globe className="h-4 w-4 shrink-0 text-primary" />
            <a href={c.website} onClick={() => trackCompanyClick(c.name, "website")} target="_blank" rel="noopener noreferrer nofollow" className="hover:text-primary">
              Visit website
            </a>
          </li>
        )}
      </ul>

      <div className="mt-auto pt-4">
        <div className="flex flex-wrap gap-2">
          <Link {...page} aria-label={`View details of ${c.name}`} className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-primary px-3 py-2.5 text-xs font-semibold text-primary-foreground hover:opacity-90">
            View details <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          {!row?.owner_id && <Link to="/dashboard/claim-company" search={{ company: companySlug(c.name) }} aria-label={`Claim ${c.name}`} className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-amber-400 px-3 py-2.5 text-xs font-bold text-slate-900 hover:bg-amber-300">
            <BadgeCheck className="h-3.5 w-3.5" /> Claim this business
          </Link>}
        </div>
      </div>
      </div>
    </li>
  );
}
