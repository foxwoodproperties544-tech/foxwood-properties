import { createFileRoute, Link } from "@tanstack/react-router";
import { FREE_LISTINGS, FREE_LISTING_DAYS, MONTHLY_PER_LISTING, MONTHLY_PLAN_LISTINGS, MONTHLY_PLAN_PRICE } from "@/lib/listing-plan";
import { PageHero } from "@/components/site/PageHero";
import heroTools from "@/assets/hero-tools.jpg";
import { absoluteUrl } from "@/lib/site-url";
import { useAuth } from "@/hooks/use-auth";
import { ArrowRight, Check, Sparkles } from "lucide-react";
import { SupportBanner } from "@/components/site/SupportBanner";

const TITLE = "Become an Agent — Foxwood Properties";
const DESC =
  "Join Foxwood Properties free as an agent or developer. List 2 properties free, then KSh 3,000 a month for 15 new listings. Reach buyers and renters across Kenya.";
const OG = absoluteUrl(heroTools);
const CANON = "https://www.foxwoodproperties.co.ke/agents/become";

export const Route = createFileRoute("/agents/become")({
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
  component: BecomeAnAgentPage,
});

function BecomeAnAgentPage() {
  const { user } = useAuth();
  const hrefFor = (slug: string) =>
    user ? `/dashboard/upgrade?tier=${slug}` : `/auth?redirect=/dashboard/upgrade?tier=${slug}`;

  return (
    <>
      <PageHero
        image={heroTools}
        size="md"
        eyebrow={<><Sparkles className="h-3.5 w-3.5" /> Become an Agent</>}
        title="Grow your real estate business with Foxwood"
        subtitle="Join free and list your first 2 properties at no cost. Then choose the monthly plan or pay per listing, by M-Pesa."
      />

      <div className="container-page mt-6">
        <SupportBanner context="agent_subscription" whatsappMessage="Hello Foxwood Properties, I need help picking an agent plan." />
      </div>

      <section className="bg-muted/30 border-y border-border">
        <div className="container-page py-14">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <h2 className="text-2xl md:text-3xl font-semibold">Choose your plan</h2>
            <p className="text-sm text-muted-foreground mt-2">
              Every account includes your public agent profile and Foxwood CRM tools.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            <div className="rounded-2xl border border-border bg-card p-6 shadow-soft flex flex-col">
              <h3 className="text-lg font-bold">Free start</h3>
              <div className="mt-3"><span className="text-3xl font-extrabold">KSh 0</span></div>
              <ul className="mt-4 space-y-2 text-sm flex-1">
                {[`Join free as an agent or company`, `Your first ${FREE_LISTINGS} listings free`, `Each live for ${FREE_LISTING_DAYS} days after approval`, "Once per account"].map((p) => (
                  <li key={p} className="flex items-start gap-2"><Check className="h-4 w-4 text-primary mt-0.5 flex-shrink-0" /><span>{p}</span></li>
                ))}
              </ul>
              <Link to={user ? "/dashboard/new" : "/auth"} className="mt-5 inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium border border-border bg-card hover:border-primary/50">
                List a property <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="relative rounded-2xl border border-primary bg-primary-soft/40 ring-2 ring-primary/30 p-6 shadow-soft flex flex-col">
              <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-primary text-primary-foreground text-[11px] font-bold uppercase tracking-wider px-3 py-1 shadow-md">Best value</span>
              <h3 className="text-lg font-bold">Monthly plan</h3>
              <div className="mt-3"><span className="text-3xl font-extrabold">KSh {MONTHLY_PLAN_PRICE.toLocaleString()}</span><span className="text-sm text-muted-foreground"> / month</span></div>
              <ul className="mt-4 space-y-2 text-sm flex-1">
                {[`${MONTHLY_PLAN_LISTINGS} new listings every month`, "Listings stay live while you keep paying", "Manage your company page in the directory", `About KSh ${MONTHLY_PER_LISTING} per listing`].map((p) => (
                  <li key={p} className="flex items-start gap-2"><Check className="h-4 w-4 text-primary mt-0.5 flex-shrink-0" /><span>{p}</span></li>
                ))}
              </ul>
              <Link to={hrefFor("monthly")} className="mt-5 inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium bg-primary text-primary-foreground hover:opacity-90">
                Get the monthly plan <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="rounded-2xl border border-border bg-card p-6 shadow-soft flex flex-col">
              <h3 className="text-lg font-bold">Pay per listing</h3>
              <div className="mt-3"><span className="text-3xl font-extrabold">From KSh 500</span></div>
              <ul className="mt-4 space-y-2 text-sm flex-1">
                {["Listing packages for 2 to 10 listings", "Good for one or two properties", "Feature any listing for KSh 500 a month", "Pay by M-Pesa"].map((p) => (
                  <li key={p} className="flex items-start gap-2"><Check className="h-4 w-4 text-primary mt-0.5 flex-shrink-0" /><span>{p}</span></li>
                ))}
              </ul>
              <Link to="/listing-packages" className="mt-5 inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium border border-border bg-card hover:border-primary/50">
                See listing packages <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
