import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Handshake, MessageCircle, Phone, ShieldCheck, Users } from "lucide-react";
import { PageHero } from "@/components/site/PageHero";
import heroAbout from "@/assets/hero-about.jpg";
import { absoluteUrl, SITE_URL } from "@/lib/site-url";
import { supportMessageFor, trackSupportClick, whatsappUrl } from "@/lib/support";
import { buildBreadcrumbs } from "@/lib/structured-data";

const NAME = "Mary Nzioka";
const PHONE_DISPLAY = "0798 606 899";
const PHONE_TEL = "+254798606899";
const TITLE = "Mary Nzioka — Director, Foxwood Properties Ltd";
const DESC =
  "Meet Mary Nzioka, Director of Foxwood Properties Ltd, Kenya's property marketplace for buying, selling, renting and leasing.";
const OG_IMAGE = absoluteUrl(heroAbout);
const CANONICAL = `${SITE_URL}/team/mary-nzioka`;
const WA = supportMessageFor("generic", "I would like to reach the Foxwood Properties leadership team.");

export const Route = createFileRoute("/team/mary-nzioka")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESC },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESC },
      { property: "og:type", content: "profile" },
      { property: "og:url", content: CANONICAL },
      { property: "og:image", content: OG_IMAGE },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: TITLE },
      { name: "twitter:description", content: DESC },
      { name: "twitter:image", content: OG_IMAGE },
    ],
    links: [{ rel: "canonical", href: CANONICAL }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Person",
          "@id": `${CANONICAL}#person`,
          name: NAME,
          jobTitle: "Director",
          url: CANONICAL,
          worksFor: { "@type": "Organization", "@id": `${SITE_URL}/#organization`, name: "Foxwood Properties Ltd", url: SITE_URL },
        }),
      },
      {
        type: "application/ld+json",
        children: JSON.stringify(buildBreadcrumbs([
          { name: "Home", url: SITE_URL },
          { name: "About Us", url: `${SITE_URL}/about-us` },
          { name: NAME, url: CANONICAL },
        ])),
      },
    ],
  }),
  component: DirectorPage,
});

function DirectorPage() {
  return (
    <>
      <PageHero
        image={heroAbout}
        imageAlt="Kenyan property skyline"
        size="md"
        eyebrow="Leadership"
        title={NAME}
        subtitle="Director, Foxwood Properties Ltd — helping lead a property marketplace Kenyans can trust."
        actions={
          <>
            <Link to="/about-us" className="btn-secondary"><ArrowLeft className="h-4 w-4" /> Back to About</Link>
            <Link to="/contact" className="btn-primary btn-primary-hover">Get in touch</Link>
          </>
        }
      />

      <section className="container-page py-16 grid gap-10 md:grid-cols-[1fr_1.6fr]">
        <div className="rounded-3xl border border-border bg-card p-8 text-center shadow-soft h-fit">
          <div className="mx-auto h-32 w-32 rounded-full bg-gradient-to-br from-secondary to-primary grid place-items-center text-primary-foreground text-4xl font-bold">MN</div>
          <div className="mt-4 text-xl font-bold">{NAME}</div>
          <div className="text-xs text-muted-foreground">Director</div>
          <div className="mt-6 grid gap-3 justify-items-center">
            <a href={`tel:${PHONE_TEL}`} className="btn-primary btn-primary-hover" aria-label={`Call ${NAME} on ${PHONE_DISPLAY}`}>
              <Phone className="h-4 w-4" /> {PHONE_DISPLAY}
            </a>
            <a
              href={whatsappUrl(WA)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackSupportClick("whatsapp", "generic")}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90"
            >
              <MessageCircle className="h-4 w-4" /> WhatsApp the team
            </a>
          </div>
        </div>

        <div className="space-y-5">
          <h2 className="text-2xl font-extrabold tracking-tight">About Mary</h2>
          <p className="text-muted-foreground">
            Mary Nzioka is a Director of Foxwood Properties Ltd. She works alongside Founder &amp; CEO{" "}
            <Link to="/team/kennedy-mutuku" className="font-semibold text-primary underline underline-offset-4 hover:text-secondary">
              Engr. Kennedy Mutua Mutuku
            </Link>{" "}
            in leading the company.
          </p>
          <p className="text-muted-foreground">
            Foxwood brings buyers, sellers, landlords, tenants, agents and developers together in one marketplace, with
            the aim of making property in Kenya simpler and more transparent. To speak with Mary, call{" "}
            <a href={`tel:${PHONE_TEL}`} className="font-semibold text-primary underline underline-offset-4 hover:text-secondary">
              {PHONE_DISPLAY}
            </a>
            .
          </p>

          <h3 className="pt-2 font-bold">What we stand for at Foxwood</h3>
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              { i: ShieldCheck, t: "Trust", d: "Listings are reviewed before they go live." },
              { i: Handshake, t: "Integrity", d: "Clear pricing and honest dealings from first call to signing." },
              { i: Users, t: "Customer first", d: "Real people, ready to help by call, email or WhatsApp." },
            ].map(({ i: Icon, t, d }) => (
              <div key={t} className="rounded-2xl border border-border bg-card p-5">
                <Icon className="h-5 w-5 text-primary" />
                <h4 className="mt-3 font-bold text-sm">{t}</h4>
                <p className="mt-1 text-xs text-muted-foreground">{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
