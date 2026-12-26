import { createFileRoute } from "@tanstack/react-router";
import { PageHero } from "@/components/site/PageHero";
import heroAbout from "@/assets/hero-about.jpg";
import { REOPEN_COOKIES } from "@/lib/google-tag";
import { renderMarkdown } from "@/lib/markdown";
import { absoluteUrl, SITE_URL } from "@/lib/site-url";

const TITLE = "Cookie Policy — Foxwood Properties";
const DESC = "How Foxwood Properties uses cookies and similar technologies.";

export const Route = createFileRoute("/cookies")({
  head: () => ({
    meta: [
      { title: TITLE }, { name: "description", content: DESC },
      { property: "og:title", content: TITLE }, { property: "og:description", content: DESC },
      { property: "og:image", content: absoluteUrl(heroAbout) },
    ],
    links: [{ rel: "canonical", href: `${SITE_URL}/cookies` }],
  }),
  component: Cookies,
});

const md = `
Last updated: 26 December 2026.

This Cookie Policy explains how **Foxwood Properties** uses cookies and similar technologies when you visit our website.

## What are cookies?
Cookies are small text files stored on your device by your browser. They help websites remember your preferences and understand how you use them.

## What we store on your device
- **Sign-in** — keeps you signed in to your account and protects it.
- **Your choices** — your saved properties, properties you viewed recently, comparison list, filters and the notices you closed.
- **This visit only** — a note that your visit has been counted, removed when you close the tab.

We do not use advertising cookies, and we do not follow you to other websites.

## How we count visitors
We keep daily totals only: how many visits we had, which pages were opened and which website or app people came from. These totals contain no name, no device number and no internet address, so they cannot identify you.

## Google Analytics, only if you accept
If you press **Accept** in our cookie notice, we also use Google Analytics. It stores cookies whose names start with **_ga**, and tells us how many people visit, which pages they open, their approximate location and the kind of device they use. Google receives this information, including your internet address, and may process it outside Kenya. We keep Google's advertising features off.

If you press **No thanks**, Google Analytics is not loaded.

## Other companies
Maps, videos and fonts on some pages come from other companies, such as Google, OpenStreetMap and YouTube. They may store their own cookies when you open those pages. Please read their policies.

## Your control
You can change your answer at any time with the button at the bottom of this page.

You can delete cookies and stored data in your browser settings at any time. If you block them completely, signing in and saving properties will not work.

## Changes
We may update this Cookie Policy from time to time. Material changes will be communicated on this page.

## Contact
Questions? Email info@foxwoodproperties.co.ke.
`;

function Cookies() {
  return (
    <>
      <PageHero image={heroAbout} size="sm" eyebrow="Legal" title="Cookie Policy" subtitle="How we use cookies on Foxwood." />
      <article className="container-page py-12 max-w-3xl">
        <div className="prose-content" dangerouslySetInnerHTML={{ __html: renderMarkdown(md) }} />
        <button type="button" onClick={() => window.dispatchEvent(new Event(REOPEN_COOKIES))} className="btn-ghost mt-8">Change my cookie choice</button>
      </article>
    </>
  );
}
