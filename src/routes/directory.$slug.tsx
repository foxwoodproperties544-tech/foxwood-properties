import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BadgeCheck, Building2, ChevronRight, ExternalLink, Globe, Mail, MapPin, MessageCircle, Pencil, Phone } from "lucide-react";
import { CompanyBadge } from "@/components/site/CompanyBadge";
import { coverFor } from "@/components/site/CompanyCover";
import { CompanyEnquiryForm } from "@/components/site/CompanyEnquiryForm";
import { CompanyGallery } from "@/components/site/CompanyGallery";
import { DirectoryPreview } from "@/components/site/DirectoryPreview";
import { absoluteUrl } from "@/lib/site-url";
import { DIRECTORY_CHECKED_ON, companyBySlug, companySlug, removeUrl } from "@/lib/business-directory";
import { companyPagesQuery, mediaFor, withPage } from "@/lib/company-pages";
import { useCompanyPage } from "@/hooks/use-company-page";
import { VerifiedTick } from "@/components/site/VerifiedBadge";
import { useAuth } from "@/hooks/use-auth";
import { useRoles } from "@/hooks/use-role";
import { PropertyCard } from "@/components/site/PropertyCard";
import { fetchPropertiesByOwner } from "@/lib/properties";
import { trackCompanyClick } from "@/lib/company-clicks";

const SITE = "https://www.foxwoodproperties.co.ke";

export const Route = createFileRoute("/directory/$slug")({
  loader: async ({ params, context }) => {
    if (!companyBySlug(params.slug)) throw notFound();
    // The page still works from the directory alone if this fails.
    const rows = await context.queryClient.ensureQueryData(companyPagesQuery).catch(() => []);
    return { row: rows.find((r) => r.slug === params.slug) };
  },
  head: ({ params, loaderData }) => {
    const found = companyBySlug(params.slug);
    const c = found && withPage(found, loaderData?.row);
    if (!c) return { meta: [{ title: "Company not found | Foxwood Properties" }, { name: "robots", content: "noindex" }] };
    const title = `${c.name}, ${c.county} | Foxwood Properties`;
    const desc = `${c.name}: ${c.services}. Contact details, location and enquiries on Foxwood Properties.`;
    const url = `${SITE}/directory/${params.slug}`;
    const image = loaderData?.row?.photos?.[0] ?? absoluteUrl(coverFor(c));
    return {
      meta: [
        { title },
        { name: "description", content: desc },
        { property: "og:title", content: title },
        { property: "og:description", content: desc },
        { property: "og:type", content: "website" },
        { property: "og:url", content: url },
        { property: "og:image", content: image },
        { name: "twitter:card", content: "summary_large_image" },
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },
  component: CompanyPage,
  notFoundComponent: () => (
    <div className="container-page py-20 text-center">
      <h1 className="text-2xl font-bold">We could not find that company</h1>
      <p className="mt-2 text-sm text-muted-foreground">It may have been removed from the directory.</p>
      <Link to="/directory" className="btn-primary btn-primary-hover mt-6 inline-flex">See all companies</Link>
    </div>
  ),
});

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "properties", label: "Properties" },
  { id: "location", label: "Location" },
  { id: "contact", label: "Contact" },
  { id: "enquire", label: "Enquire" },
];

function CompanyPage() {
  const { slug } = Route.useParams();
  const [showMap, setShowMap] = useState(false);
  const base = companyBySlug(slug)!;
  useEffect(() => { trackCompanyClick(base.name, "view"); }, [base.name]);
  const row = useCompanyPage(base.name);
  const c = withPage(base, row);
  const media = mediaFor(c.name, row);
  const { user } = useAuth();
  const { isAdmin } = useRoles();
  const claimed = !!row?.owner_id;
  const canEdit = isAdmin || (claimed && row?.owner_id === user?.id);
  const { data: listings = [] } = useQuery({ queryKey: ["owner-properties", row?.owner_id], enabled: claimed, queryFn: () => fetchPropertiesByOwner(row!.owner_id!) });
  const photos = media.photos.length ? media.photos : [coverFor(c)];
  // A postal box or a bare town cannot be pinned on a map.
  const hasStreet = !c.address.startsWith("P.O.") && c.address.includes(",");
  const place = encodeURIComponent(`${c.name}, ${c.address}, Kenya`);
  const tel = c.phone?.replace(/\s/g, "");
  const card = "scroll-mt-32 rounded-2xl border border-border bg-card p-5 sm:p-6";

  return (
    <div className="bg-muted/30 pb-16">
      <div className="border-b border-border bg-background">
        <div className="container-page pt-5">
          <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
            <Link to="/" className="hover:text-primary">Home</Link><ChevronRight className="h-3.5 w-3.5" />
            <Link to="/directory" className="hover:text-primary">Companies</Link><ChevronRight className="h-3.5 w-3.5" />
            <Link to="/directory" search={{ service: c.categories[0] }} className="hover:text-primary">{c.categories[0]}</Link><ChevronRight className="h-3.5 w-3.5" />
            <span className="font-semibold text-foreground">{c.name}</span>
          </nav>

          <CompanyGallery key={slug} name={c.name} photos={photos} />
          {media.photos.length === 0 && <p className="mt-2 text-xs text-muted-foreground">This photo is an illustration, not a picture of the company.</p>}

          <div className="flex flex-col gap-5 py-6 md:flex-row md:items-center">
            <div className="flex min-w-0 flex-1 items-start gap-4">
              <CompanyBadge company={c} className="h-20 w-20 text-2xl" />
              <div className="min-w-0">
                <h1 className="text-2xl font-bold leading-tight sm:text-3xl">{c.name}{row?.verified && <VerifiedTick what="company" className="ml-2 text-xs" />}</h1>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {c.categories.map((x) => <span key={x} className="rounded-full bg-primary-soft px-2.5 py-1 text-xs font-semibold text-primary">{x}</span>)}
                </div>
                <p className="mt-2 text-sm text-muted-foreground">{c.services}</p>
                <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground"><MapPin className="h-4 w-4 text-primary" /> {c.county} County</p>
                {claimed && <p className="mt-1 flex items-center gap-1 text-sm font-semibold text-primary"><Building2 className="h-4 w-4" /> Claimed by the company</p>}
              </div>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row md:w-64 md:flex-col">
              {canEdit && (
                <Link to="/dashboard/company-page" search={{ company: slug }} className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-amber-400 px-5 py-3 font-bold text-slate-900 shadow-soft transition hover:bg-amber-300">
                  <Pencil className="h-5 w-5" /> Edit this page
                </Link>
              )}
              {!claimed && !canEdit && (
                <Link to="/dashboard/claim-company" search={{ company: slug }} className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-amber-400 px-5 py-3 font-bold text-slate-900 shadow-soft transition hover:bg-amber-300">
                  <BadgeCheck className="h-5 w-5" /> Claim this business
                </Link>
              )}
              <a href="#enquire" className="btn-primary btn-primary-hover flex-1 justify-center"><MessageCircle className="h-4 w-4" /> Send enquiry</a>
            </div>
          </div>

          <nav aria-label="On this page" className="-mb-px flex gap-6 overflow-x-auto text-sm font-semibold">
            {TABS.map((t) => (
              <a key={t.id} href={`#${t.id}`} className="shrink-0 border-b-2 border-transparent py-3 text-muted-foreground hover:border-primary hover:text-primary">{t.label}</a>
            ))}
          </nav>
        </div>
      </div>

      <div className="container-page mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          <section id="overview" className={card}>
            <span className="text-xs font-semibold uppercase tracking-wider text-secondary">Company overview</span>
            <h2 className="mt-1 text-xl font-bold">About {c.name}</h2>
            {row?.about && <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-foreground/80">{row.about}</p>}
            <p className="mt-3 text-sm leading-relaxed text-foreground/80">
              {c.services.replace(/\.$/, "")}. {hasStreet ? `Based at ${c.address}.` : `Based in ${c.county} County.`}
            </p>
            <h3 className="mt-5 text-sm font-bold">Services</h3>
            <ul className="mt-2 flex flex-wrap gap-2">
              {c.categories.map((x) => (
                <li key={x}><Link to="/directory" search={{ service: x }} className="inline-block rounded-full border border-border px-3 py-1.5 text-sm hover:border-primary hover:text-primary">{x}</Link></li>
              ))}
            </ul>
            <p className="mt-5 text-xs text-muted-foreground">
              Source: <a href={c.source.url} target="_blank" rel="noopener noreferrer nofollow" className="underline hover:text-primary">{c.source.label}</a>, checked {DIRECTORY_CHECKED_ON}.{claimed && " The company has since updated this page itself."} We have not checked the company's licence. Confirm it with the regulator before you pay anyone.
            </p>
          </section>

          <section id="properties" className={card}>
            <h2 className="text-xl font-bold">Properties by {c.name}</h2>
            {listings.length > 0 ? (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">{listings.map((p) => <PropertyCard key={p.id} p={p} />)}</div>
            ) : (
              <div className="mt-4 rounded-xl border-2 border-dashed border-amber-300 bg-amber-50 p-6 text-center text-slate-900">
                <Building2 className="mx-auto h-8 w-8 text-amber-600" />
                <p className="mt-2 font-semibold">No properties added yet</p>
                {!claimed && <p className="mx-auto mt-1 max-w-md text-sm text-slate-700">Do you work at {c.name}? Claim this business to add your properties, photos and details here.</p>}
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {!claimed && <Link to="/dashboard/claim-company" search={{ company: slug }} className="inline-flex items-center gap-2 rounded-full bg-amber-400 px-5 py-2.5 text-sm font-bold hover:bg-amber-300"><BadgeCheck className="h-4 w-4" /> Claim this business</Link>}
                  <Link to="/properties" className="inline-flex items-center rounded-full border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold hover:border-primary">See all Foxwood properties</Link>
                </div>
              </div>
            )}
          </section>

          <section id="location" className={card}>
            <h2 className="text-xl font-bold">Location</h2>
            <p className="mt-2 flex items-start gap-2 text-sm"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> {c.address}</p>
            {hasStreet ? (
              <>
                {showMap ? (
                  <iframe title={`Map of ${c.name}`} src={`https://www.google.com/maps?q=${place}&output=embed`} loading="lazy" className="mt-4 h-72 w-full rounded-xl border border-border" />
                ) : (
                  <button type="button" onClick={() => setShowMap(true)} className="mt-4 grid h-40 w-full place-items-center rounded-xl border border-border bg-primary-soft text-sm font-semibold text-primary hover:border-primary">
                    <span className="flex items-center gap-2"><MapPin className="h-5 w-5" /> Show on Google Maps</span>
                  </button>
                )}
                <a href={`https://www.google.com/maps/dir/?api=1&destination=${place}`} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">Get directions <ExternalLink className="h-3.5 w-3.5" /></a>
              </>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">We do not have a street address for this company yet.</p>
            )}
          </section>
        </div>

        <aside className="space-y-6">
          <section id="contact" className={card}>
            <span className="text-xs font-semibold uppercase tracking-wider text-secondary">Direct contact</span>
            <h2 className="mt-1 text-lg font-bold">Contact {c.name}</h2>
            <ul className="mt-3 space-y-2.5 text-sm">
              {c.phone && <li className="flex items-center gap-2"><Phone className="h-4 w-4 shrink-0 text-primary" /><a href={`tel:${tel}`} onClick={() => trackCompanyClick(c.name, "call")} className="hover:text-primary">{c.phone}</a></li>}
              {c.email && <li className="flex items-center gap-2"><Mail className="h-4 w-4 shrink-0 text-primary" /><a href={`mailto:${c.email}`} onClick={() => trackCompanyClick(c.name, "email")} className="min-w-0 break-all hover:text-primary">{c.email}</a></li>}
              {c.website && <li className="flex items-center gap-2"><Globe className="h-4 w-4 shrink-0 text-primary" /><a href={c.website} target="_blank" rel="noopener noreferrer nofollow" onClick={() => trackCompanyClick(c.name, "website")} className="min-w-0 break-all hover:text-primary">{new URL(c.website).hostname.replace(/^www\./, "")}</a></li>}
              {!c.phone && !c.email && !c.website && <li className="text-muted-foreground">We do not have a phone number yet. Send an enquiry below and we will help you reach them.</li>}
            </ul>
            <div className="mt-4 space-y-2">
              {c.phone && <a href={`tel:${tel}`} onClick={() => trackCompanyClick(c.name, "call")} className="btn-primary btn-primary-hover w-full justify-center"><Phone className="h-4 w-4" /> Call now</a>}
              {!claimed && <Link to="/dashboard/claim-company" search={{ company: slug }} className="flex w-full items-center justify-center gap-2 rounded-full border-2 border-amber-400 bg-amber-50 px-5 py-2.5 text-sm font-bold text-slate-900 hover:bg-amber-100"><BadgeCheck className="h-4 w-4" /> Claim this business</Link>}
            </div>
            <a href={removeUrl(c.name)} target="_blank" rel="noopener noreferrer" className="mt-3 block text-center text-xs text-muted-foreground underline hover:text-primary">Ask us to remove this listing</a>
          </section>

          <CompanyEnquiryForm key={companySlug(c.name)} company={c.name} />
        </aside>
      </div>

      <DirectoryPreview className="pt-12" title="Similar companies" categories={[c.categories[0]]} exclude={c.name} initial={3} />
    </div>
  );
}
