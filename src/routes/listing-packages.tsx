import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { PackagePageShell } from "@/components/site/PackagePageShell";
import { PricingGrid } from "@/components/site/PricingGrid";
import { listActivePackages } from "@/lib/packages.functions";
import heroTools from "@/assets/hero-tools.jpg";
import { Crown, Gift, Home } from "lucide-react";
import { FREE_LISTINGS, FREE_LISTING_DAYS, MONTHLY_PER_LISTING, MONTHLY_PLAN_LISTINGS, MONTHLY_PLAN_PRICE, packageRange } from "@/lib/listing-plan";
import { SupportBanner } from "@/components/site/SupportBanner";

const qo = queryOptions({ queryKey: ["active-packages"], queryFn: () => listActivePackages() });

export const Route = createFileRoute("/listing-packages")({
  component: Page,
  loader: ({ context }) => context.queryClient.ensureQueryData(qo),
  head: () => ({
    meta: [
      { title: "Listing Prices and Monthly Plan — Foxwood Properties" },
      { name: "description", content: "List your first 2 properties free. Then pay per listing package, or KSh 3,000 a month for 15 new listings. Pay with M-Pesa." },
      { property: "og:title", content: "Listing Packages — Foxwood Properties" },
      { property: "og:description", content: "Post a property with the right visibility. Compare listing packages." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://www.foxwoodproperties.co.ke/listing-packages" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://www.foxwoodproperties.co.ke/listing-packages" }],
    scripts: [{
      type: "application/ld+json",
      children: JSON.stringify({
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: "https://www.foxwoodproperties.co.ke/" },
          { "@type": "ListItem", position: 2, name: "Listing Packages", item: "https://www.foxwoodproperties.co.ke/listing-packages" },
        ],
      }),
    }],
  }),
});

function Page() {
  const { data: pkgs } = useSuspenseQuery(qo);
  const range = packageRange(pkgs as any);
  return (
    <PackagePageShell
      eyebrow={<><Home className="h-3.5 w-3.5" /> Listing Packages</>}
      title="List your first 2 properties free"
      subtitle="Then choose the monthly plan for 15 new listings a month, or pay per listing package. Pay with M-Pesa."
      hero={heroTools}
      crumbs={[{ label: "Home", to: "/" }, { label: "Listing Packages" }]}
      intro={<>Joining is free for agents and companies. Your first {FREE_LISTINGS} listings are free and stay live for {FREE_LISTING_DAYS} days each after approval. After that, the monthly plan is the cheapest way to keep listing; packages suit someone with one or two properties.</>}
      ctaTitle="Ready to list your property?"
      ctaSubtitle="Create your listing. Your first 2 are free; we review each listing before it goes live."
      ctaHref="/dashboard/new"
      ctaLabel="List a property"
      faqs={[
        { q: "Is it free to join?", a: "Yes. Signing up as an agent or company is free, and your first 2 listings are free for 10 days each. This is given once per account." },
        { q: "What does the monthly plan include?", a: "For KSh 3,000 a month you can add 15 new listings. They stay live while you keep paying each month. A 16th listing in the same month is paid with a package. The same plan lets you manage your company page in our directory." },
        { q: "How does payment work?", a: "You pay by M-Pesa following the steps on the payment page. Your listing moves into admin review as soon as payment is confirmed." },
        { q: "Does my listing publish immediately?", a: "Once payment is confirmed, our team reviews the listing to confirm quality and accuracy. Approved listings go live within a few hours." },
        { q: "What happens when my package expires?", a: "Your listing is auto-expired at the end of the duration. You can renew from your dashboard to keep it live." },
        { q: "Can I upgrade or downgrade later?", a: "Yes. From your dashboard you can start a new package on the same property at any time." },
      ]}
    >
      <div className="grid gap-5 md:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-6">
          <Gift className="h-6 w-6 text-primary" />
          <h2 className="mt-3 text-xl font-bold">Free start</h2>
          <p className="mt-1 text-3xl font-black">KSh 0</p>
          <p className="mt-2 text-sm text-muted-foreground">Your first {FREE_LISTINGS} listings, live for {FREE_LISTING_DAYS} days each after approval. Once per account.</p>
          <Link to="/dashboard/new" className="mt-4 btn-ghost inline-flex">List a property</Link>
        </div>
        <div className="rounded-2xl border-2 border-primary bg-card p-6 shadow-lg">
          <div className="flex items-center justify-between">
            <Crown className="h-6 w-6 text-primary" />
            <span className="text-[10px] uppercase font-bold text-primary bg-primary-soft px-2 py-0.5 rounded-full">Best value</span>
          </div>
          <h2 className="mt-3 text-xl font-bold">Monthly plan</h2>
          <p className="mt-1 text-3xl font-black">KSh {MONTHLY_PLAN_PRICE.toLocaleString()}<span className="text-sm font-medium text-muted-foreground"> / month</span></p>
          <p className="mt-2 text-sm text-muted-foreground">{MONTHLY_PLAN_LISTINGS} new listings every month, live while you keep paying, plus your company page. About <b className="text-foreground">KSh {MONTHLY_PER_LISTING} per listing</b> a month.</p>
          <Link to="/dashboard/upgrade" search={{ tier: "monthly" }} className="mt-4 btn-primary btn-primary-hover inline-flex"><Crown className="h-4 w-4" /> Get the monthly plan</Link>
        </div>
      </div>
      <div>
        <h2 className="text-2xl font-bold">Or pay per listing package</h2>
        {range && (
          <p className="mt-1 text-sm text-muted-foreground">
            With a package, one listing for a month works out at KSh {range.min.toLocaleString()} to KSh {range.max.toLocaleString()}, against KSh {MONTHLY_PER_LISTING} on the monthly plan.
          </p>
        )}
        <div className="mt-6"><PricingGrid packages={pkgs as any} /></div>
      </div>
      <div className="mt-8">
        <SupportBanner context="listing_packages" whatsappMessage="Hello Foxwood Properties, I need help choosing a listing package." />
      </div>
    </PackagePageShell>
  );
}
