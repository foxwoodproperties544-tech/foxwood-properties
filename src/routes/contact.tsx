import { createFileRoute } from "@tanstack/react-router";
import { Mail, MapPin, Phone, MessageCircle, Clock } from "lucide-react";
import { useState, type FormEvent } from "react";
import { PageHero } from "@/components/site/PageHero";
import heroContact from "@/assets/hero-contact.jpg";
import { absoluteUrl } from "@/lib/site-url";
import { SUPPORT_PHONE_DISPLAY, SUPPORT_PHONE_TEL, trackSupportClick, whatsappUrl } from "@/lib/support";

// Second line: Mary Nzioka, Director.
const SECOND_PHONE_DISPLAY = "+254 798 606 899";
const SECOND_PHONE_TEL = "+254798606899";

const OG_IMAGE = absoluteUrl(heroContact);
const TITLE = "Contact — Foxwood Properties";
const DESC = "Get in touch with Foxwood Properties. Call, email, or WhatsApp us on +254 759 556 026.";

export const Route = createFileRoute("/contact")({
  head: () => ({ links: [{ rel: "canonical", href: "https://www.foxwoodproperties.co.ke/contact" }],
    meta: [
      { title: TITLE },
      { name: "description", content: DESC },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESC },
      { property: "og:type", content: "website" },
      { property: "og:image", content: OG_IMAGE },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: TITLE },
      { name: "twitter:description", content: DESC },
      { name: "twitter:image", content: OG_IMAGE },
    ],
  }),
  component: Contact,
});

function Contact() {
  // Set after submit: the WhatsApp link holding the visitor's message.
  const [waHref, setWaHref] = useState<string | null>(null);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const get = (k: string) => String(f.get(k) ?? "").trim();
    const phone = get("phone");
    const href = whatsappUrl(
      [
        "Hello Foxwood Properties,",
        "",
        get("message"),
        "",
        `Name: ${get("name")}`,
        `Email: ${get("email")}`,
        ...(phone ? [`Phone: ${phone}`] : []),
      ].join("\n"),
    );
    setWaHref(href);
    trackSupportClick("whatsapp", "contact");
    window.open(href, "_blank", "noopener,noreferrer");
  }

  return (
    <>
      <PageHero
        image={heroContact}
        eyebrow="Contact"
        title="Let's talk property"
        subtitle="We usually respond within a few hours. Prefer chat? WhatsApp works best."
      />

      <section className="container-page py-14 grid gap-10 lg:grid-cols-[1fr_1.2fr]">
        <div className="space-y-4">
          <div className="rounded-2xl border border-primary/20 bg-primary-soft p-6">
            <div className="text-xs uppercase tracking-wider text-primary/80 font-semibold">Customer support</div>
            <div className="mt-1 text-2xl font-bold text-primary">{SUPPORT_PHONE_DISPLAY}</div>
            <p className="mt-1 text-sm text-foreground/70">We usually reply within a few minutes on WhatsApp.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <a
                href={`tel:${SUPPORT_PHONE_TEL}`}
                onClick={() => trackSupportClick("call", "contact")}
                className="btn-primary btn-primary-hover !py-2 !px-4 text-sm"
              >
                <Phone className="h-4 w-4" /> Call Now
              </a>
              <a
                href={whatsappUrl()}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackSupportClick("whatsapp", "contact")}
                className="btn-secondary !py-2 !px-4 text-sm"
              >
                <MessageCircle className="h-4 w-4" /> WhatsApp
              </a>
            </div>
          </div>
          {[
            {i: MapPin, t: "Office", v: "Westlands, Nairobi, Kenya"},
            {i: Phone, t: "Phone", v: SUPPORT_PHONE_DISPLAY, href: `tel:${SUPPORT_PHONE_TEL}`, v2: SECOND_PHONE_DISPLAY, href2: `tel:${SECOND_PHONE_TEL}`},
            {i: MessageCircle, t: "WhatsApp", v: SUPPORT_PHONE_DISPLAY, href: whatsappUrl()},
            {i: Mail, t: "Email", v: "info@foxwoodproperties.co.ke", href: "mailto:info@foxwoodproperties.co.ke"},
            {i: Clock, t: "Business hours", v: "Mon–Sat, 8:00 AM – 6:00 PM EAT"},
          ].map(({i:Icon,t,v,href,v2,href2}: any) => (
            <div key={t} className="flex items-start gap-4 rounded-2xl border border-border p-5 bg-card">
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary"><Icon className="h-5 w-5" /></div>
              <div>
                <div className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">{t}</div>
                {href ? (
                  <a href={href} target={href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer" className="font-semibold mt-0.5 hover:text-primary">{v}</a>
                ) : (
                  <div className="font-semibold mt-0.5">{v}</div>
                )}
                {v2 && <a href={href2} className="block font-semibold mt-1 hover:text-primary">{v2}</a>}
              </div>
            </div>
          ))}
          <div className="aspect-[4/3] rounded-2xl border border-border bg-muted grid place-items-center text-muted-foreground text-sm">
            <div className="text-center"><MapPin className="h-6 w-6 mx-auto text-primary mb-2" />Map preview</div>
          </div>
        </div>

        <form
          onSubmit={onSubmit}
          className="rounded-2xl border border-border bg-card p-6 shadow-soft"
        >
          <h2 className="text-xl font-bold">Send us a message</h2>
          <p className="mt-1 text-sm text-muted-foreground">Your message opens in WhatsApp, ready to send.</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <input required name="name" maxLength={100} autoComplete="name" aria-label="Full name" placeholder="Full name" className="rounded-xl border border-border px-4 py-3 text-sm outline-none focus:border-primary" />
            <input required name="email" type="email" maxLength={255} autoComplete="email" aria-label="Email" placeholder="Email" className="rounded-xl border border-border px-4 py-3 text-sm outline-none focus:border-primary" />
            <input name="phone" type="tel" maxLength={30} autoComplete="tel" aria-label="Phone (optional)" placeholder="Phone (optional)" className="rounded-xl border border-border px-4 py-3 text-sm outline-none focus:border-primary sm:col-span-2" />
            <textarea required name="message" maxLength={1500} aria-label="How can we help?" rows={5} placeholder="How can we help?" className="rounded-xl border border-border px-4 py-3 text-sm outline-none focus:border-primary sm:col-span-2" />
          </div>
          <button className="btn-primary btn-primary-hover mt-4"><MessageCircle className="h-4 w-4" /> Send on WhatsApp</button>
          {waHref && (
            <p className="mt-3 text-sm text-primary" role="status">
              Your message is ready. Press send in WhatsApp so it reaches us. If WhatsApp did not open,{" "}
              <a href={waHref} target="_blank" rel="noopener noreferrer" className="font-semibold underline">open it here</a>.
            </p>
          )}
        </form>
      </section>
    </>
  );
}
