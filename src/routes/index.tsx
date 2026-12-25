import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Search, MapPin, Home, ShieldCheck, Users, BadgeCheck, Building2, Headphones, KeyRound, Wallet, ArrowRight, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchPublishedProperties } from "@/lib/properties";
import { listingsForServer } from "@/lib/ssr-listings";
import p1 from "@/assets/p1.jpg";
import { categoryCards, locations, counties } from "@/lib/mock-data";
import { PropertyCard } from "@/components/site/PropertyCard";
import { RecentlyViewedRail } from "@/components/site/RecentlyViewedRail";
import { AdSlot } from "@/components/site/AdSlot";
import { DIRECTORY_COMPANIES } from "@/lib/business-directory";
import { HomeBlog } from "@/components/site/HomeBlog";
import { DirectoryPreview } from "@/components/site/DirectoryPreview";

const HERO_IMAGE = p1;

/** Price choices for the search box, as [label, min, max] in shillings. */
const PRICES = {
  sale: [["Under 5M", "", "5000000"], ["5M – 20M", "5000000", "20000000"], ["20M – 50M", "20000000", "50000000"], ["Over 50M", "50000000", ""]],
  rent: [["Under 30K", "", "30000"], ["30K – 80K", "30000", "80000"], ["80K – 200K", "80000", "200000"], ["Over 200K", "200000", ""]],
} as const;

const TITLE = "Property for Sale and Rent in Kenya | Foxwood Properties";
const DESC = "Find land, houses, apartments, hotels and short stays for sale, rent or lease in Nairobi, Kiambu, Machakos, Kajiado and across Kenya. Contact agents directly.";

export const Route = createFileRoute("/")({
  loader: async () => ({ listings: await listingsForServer() }),
  component: Index,
  head: () => ({
    links: [
      { rel: "canonical", href: "https://www.foxwoodproperties.co.ke/" },
      { rel: "preload", as: "image", href: HERO_IMAGE, fetchpriority: "high" },
    ],
    meta: [
      { title: TITLE },
      { name: "description", content: DESC },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESC },
      { property: "og:url", content: "https://www.foxwoodproperties.co.ke/" },
    ],
  }),
});

/** One labelled drop-down in the search bar. */
function HeroSelect({ icon: Icon, label, value, onChange, options }: {
  icon: LucideIcon; label: string; value: string; onChange: (v: string) => void; options: [string, string][];
}) {
  return (
    <label className="flex min-w-0 cursor-pointer items-center gap-2.5 rounded-2xl px-2 py-1.5 hover:bg-muted/60 lg:px-4 lg:py-2">
      <span className="hidden h-9 w-9 shrink-0 place-items-center rounded-full bg-primary-soft text-primary sm:grid md:hidden lg:grid"><Icon className="h-4 w-4" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs text-muted-foreground">{label}</span>
        <select value={value} onChange={(e) => onChange(e.target.value)} className="w-full cursor-pointer truncate bg-transparent text-sm font-semibold text-foreground outline-none">
          {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
        </select>
      </span>
    </label>
  );
}

function Index() {
  const navigate = useNavigate();
  const [q, setQ] = useState({ category: "For Sale", type: "", county: "", price: "" });
  // Real, published listings only. Counts are hidden while there are none.
  const { data: live = [] } = useQuery({
    queryKey: ["published-properties"],
    queryFn: fetchPublishedProperties,
    initialData: Route.useLoaderData().listings ?? undefined,
    staleTime: 60_000,
  });
  const liveIn = (place: string) => live.filter((p) => p.county === place || p.town === place).length;
  const featured = (live.some((p) => p.featured) ? live.filter((p) => p.featured) : live).slice(0, 6);

  const prices = q.category === "For Sale" ? PRICES.sale : PRICES.rent;
  function search() {
    const [, minPrice, maxPrice] = prices.find(([label]) => label === q.price) ?? ["", "", ""];
    navigate({ to: "/properties", search: { category: q.category, type: q.type, county: q.county, minPrice, maxPrice } as any });
  }

  return (
    <>
      {/* HERO */}
      <section className="container-page pb-8 pt-3 md:pt-4">
        <div className="relative overflow-hidden rounded-3xl bg-[linear-gradient(110deg,#d9efec_0%,#e6f1fb_40%,#bcdcf8_100%)] md:rounded-[2rem]">
          <img
            src={HERO_IMAGE}
            alt="Modern two-storey home with a garden"
            width={1200}
            height={800}
            fetchPriority="high"
            decoding="async"
            className="absolute inset-x-0 bottom-0 h-48 w-full object-cover object-[50%_30%] [mask-image:linear-gradient(to_bottom,transparent,black_45%)] md:inset-y-0 md:left-auto md:right-0 md:h-full md:w-[56%] xl:w-[66%] md:[mask-image:linear-gradient(to_right,transparent,black_38%)]"
          />
          <p className="absolute right-5 top-5 hidden items-center gap-2 rounded-full bg-white/90 px-4 py-2 text-xs font-semibold text-slate-800 shadow-soft lg:flex">
            <Building2 className="h-4 w-4 text-primary" /> {DIRECTORY_COMPANIES.length} companies · 47 counties
          </p>
          <div className="relative px-5 pb-40 pt-5 text-slate-900 sm:px-8 md:max-w-[54%] md:pb-24 md:pt-10 xl:max-w-[34rem] lg:px-12">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/80 px-3 py-1.5 text-xs font-semibold text-primary">
              <Home className="h-3.5 w-3.5" /> Your gateway to prime deals
            </span>
            <h1 className="mt-3 text-[2rem] font-extrabold sm:text-4xl leading-[1.08] tracking-tight lg:text-[2.75rem] xl:text-[3.25rem]">
              Find your perfect property in{" "}
              <span className="relative inline-block text-secondary">
                Kenya
                <svg aria-hidden="true" viewBox="0 0 120 10" preserveAspectRatio="none" className="absolute -bottom-1.5 left-0 h-2 w-full"><path d="M2 8C35 2 80 1 118 5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>
              </span>
            </h1>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-700 lg:mt-4 lg:text-base">
              Homes, land, hotels and short stays for sale, rent or lease across all 47 counties.
            </p>
            <div className="mt-4 flex flex-wrap gap-2 max-sm:[&>a]:!px-3 max-sm:[&>a]:!text-[13px] max-[379px]:[&_svg]:hidden md:max-lg:[&>a]:!px-4 lg:mt-5 lg:gap-2.5">
              <Link to="/properties" className="btn-primary btn-primary-hover">Find Properties <ArrowRight className="h-4 w-4" /></Link>
              <Link to="/services/list" className="btn-ghost !border-white !bg-white !text-slate-900 hover:!text-primary">List Your Property</Link>
            </div>
          </div>
        </div>

        {/* SEARCH */}
        <form
          aria-label="Search properties"
          onSubmit={(e) => { e.preventDefault(); search(); }}
          className="relative z-10 mx-2 -mt-14 grid grid-cols-2 gap-x-3 gap-y-1 rounded-3xl border border-border bg-card p-3 shadow-lift sm:mx-6 md:-mt-12 md:grid-cols-4 lg:mx-6 xl:mx-16 lg:grid-cols-[1fr_1.15fr_1.15fr_1.15fr_auto] lg:items-center lg:gap-0 lg:rounded-full lg:p-2.5"
        >
          <HeroSelect icon={KeyRound} label="I want to" value={q.category} onChange={(category) => setQ({ ...q, category, price: "" })}
            options={[["For Sale", "Buy"], ["For Rent", "Rent"], ["For Lease", "Lease"]]} />
          <HeroSelect icon={MapPin} label="Location" value={q.county} onChange={(county) => setQ({ ...q, county })}
            options={[["", "Any county"], ...counties.map((c): [string, string] => [c, c])]} />
          <HeroSelect icon={Home} label="Property type" value={q.type} onChange={(type) => setQ({ ...q, type })}
            options={[["", "Any type"], ...["Houses", "Apartments", "Land / Plots", "Airbnbs", "Commercial", "Office Spaces", "Shops", "Warehouses", "Farms", "Holiday Homes", "Hotels"].map((t): [string, string] => [t, t])]} />
          <HeroSelect icon={Wallet} label="Price (KSh)" value={q.price} onChange={(price) => setQ({ ...q, price })}
            options={[["", "Any price"], ...prices.map(([label]): [string, string] => [label, label])]} />
          <div className="col-span-2 pt-2 md:col-span-4 lg:col-span-1 lg:pl-2 lg:pt-0">
            <button type="submit" className="btn-primary btn-primary-hover w-full justify-center lg:!px-7 lg:!py-3.5"><Search className="h-4 w-4" /> Search</button>
          </div>
        </form>
      </section>

      {/* TRUST STRIP */}
      <section className="border-b border-border bg-muted/40">
        <div className="container-page py-6 flex items-center justify-between gap-6 flex-wrap">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Trusted across Kenya</p>
          <div className="flex items-center gap-6 md:gap-10 flex-wrap text-sm text-foreground/60">
            <span className="flex items-center gap-2"><BadgeCheck className="h-4 w-4 text-primary" /> Verified listings</span>
            <span className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-primary" /> Secure inquiries</span>
            <span className="flex items-center gap-2"><Users className="h-4 w-4 text-primary" /> Vetted agents</span>
          </div>
        </div>
      </section>


      {/* FEATURED: real published listings only, hidden while there are none */}
      {featured.length > 0 && (
      <section className="container-page py-16 md:py-24">
        <div className="flex items-end justify-between gap-4 flex-wrap">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-secondary">Handpicked</span>
            <h2 className="text-3xl md:text-4xl font-bold mt-1">Featured Properties</h2>
            <p className="mt-2 text-muted-foreground max-w-lg">Explore our top picks — verified listings from trusted agents across Kenya.</p>
          </div>
          <Link to="/properties" className="btn-ghost">View all <ArrowRight className="h-4 w-4" /></Link>
        </div>
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {featured.map(p => <PropertyCard key={p.id} p={p} />)}
        </div>
      </section>
      )}

      {/* SERVICES DIRECTORY */}
      <DirectoryPreview
        className="py-16 md:py-20"
        title="Property companies in Kenya"
        subtitle="Homes, land, hotels, short stays, estate agencies, surveyors and property lawyers."
        initial={7}
        showSponsored
      />

      <HomeBlog />

      {/* SPONSORED */}
      <section className="container-page">
        <AdSlot placement="homepage_banner" className="aspect-[1200/300]" />
      </section>



      {/* WHY */}
      <section className="bg-muted/50 py-16 md:py-24">
        <div className="container-page">
          <div className="text-center max-w-2xl mx-auto">
            <span className="text-xs font-semibold uppercase tracking-wider text-secondary">Why Foxwood</span>
            <h2 className="text-3xl md:text-4xl font-bold mt-1">Real estate, done right</h2>
            <p className="mt-3 text-muted-foreground">We combine local expertise, verified data, and a network of trusted partners.</p>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {i: BadgeCheck, t: "Verified Listings", d: "Every listing is reviewed for accuracy before it goes live."},
              {i: Users, t: "Trusted Agents", d: "Work with vetted, professional real estate agents."},
              {i: Search, t: "Easy Property Search", d: "Powerful filters get you to the right listing fast."},
              {i: Wallet, t: "Affordable Prices", d: "Fair market pricing with transparent fees."},
              {i: ShieldCheck, t: "Secure Transactions", d: "Guidance and safeguards from search to signing."},
              {i: Headphones, t: "Excellent Support", d: "Real people, ready to help — call, email, or WhatsApp."},
            ].map(({i:Icon, t, d}) => (
              <div key={t} className="rounded-2xl bg-background border border-border p-6 shadow-soft hover:shadow-glow transition">
                <div className="grid h-11 w-11 place-items-center rounded-xl bg-primary-soft text-primary"><Icon className="h-5 w-5" /></div>
                <h3 className="mt-4 font-semibold">{t}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground">{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CATEGORIES */}
      <section className="container-page py-16 md:py-24">
        <div className="flex items-end justify-between gap-4 flex-wrap">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-secondary">Explore</span>
            <h2 className="text-3xl md:text-4xl font-bold mt-1">Browse by Category</h2>
          </div>
        </div>
        <div className="mt-8 grid gap-5 grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
          {categoryCards.map(c => (
            <Link key={c.title} to="/properties" search={{ type: c.type } as any}
              className="group relative rounded-2xl overflow-hidden aspect-[4/5] block">
              <img src={c.img} alt={c.title} loading="lazy" className="h-full w-full object-cover group-hover:scale-105 transition" />
              <div className="absolute inset-0 bg-gradient-to-t from-foreground/85 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-4 text-white">
                <div className="font-semibold">{c.title}</div>
                <div className="text-xs text-white/75 mt-0.5 flex items-center gap-1">Explore <ArrowRight className="h-3 w-3" /></div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* LOCATIONS */}
      <section className="bg-muted/50 py-16 md:py-24">
        <div className="container-page">
          <div className="text-center max-w-2xl mx-auto">
            <span className="text-xs font-semibold uppercase tracking-wider text-secondary">Popular</span>
            <h2 className="text-3xl md:text-4xl font-bold mt-1">Locations we love</h2>
            <p className="mt-3 text-muted-foreground">From Nairobi's leafy suburbs to coastal Mombasa, discover Kenya's best neighbourhoods.</p>
          </div>
          <div className="mt-10 grid gap-4 grid-cols-2 md:grid-cols-4">
            {locations.map(l => (
              <Link key={l.name} to="/properties" search={{ q: l.name } as any}
                className="group relative rounded-2xl overflow-hidden aspect-[5/4]">
                <img src={l.img} alt={l.name} loading="lazy" className="h-full w-full object-cover group-hover:scale-105 transition" />
                <div className="absolute inset-0 bg-gradient-to-t from-foreground/80 to-foreground/10" />
                <div className="absolute inset-x-0 bottom-0 p-4 text-white">
                  <div className="font-semibold">{l.name}</div>
                  {liveIn(l.name) > 0 && (
                    <div className="text-xs text-white/80">{liveIn(l.name)} {liveIn(l.name) === 1 ? "property" : "properties"}</div>
                  )}
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <RecentlyViewedRail />



      {/* CTA */}
      <section className="container-page pb-24">
        <div className="relative overflow-hidden rounded-3xl bg-primary text-primary-foreground p-10 md:p-16">
          <div className="absolute -right-20 -top-20 h-72 w-72 rounded-full bg-secondary/30 blur-3xl" />
          <div className="absolute -left-20 -bottom-20 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
          <div className="relative max-w-2xl">
            <h2 className="text-3xl md:text-5xl font-extrabold">Ready to Find Your Next Property?</h2>
            <p className="mt-3 text-primary-foreground/85">Join thousands of Kenyans discovering their next home, plot, or investment with Foxwood.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link to="/properties" className="btn-secondary">Browse Properties</Link>
              <Link to="/contact" className="btn-ghost !bg-white/10 !border-white/25 !text-white hover:!bg-white/20">Contact Us</Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
