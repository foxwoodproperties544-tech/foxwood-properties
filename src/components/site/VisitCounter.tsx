import { useEffect } from "react";
import { useRouterState } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

const KNOWN: [RegExp, string][] = [
  [/(^|\.)google\./, "Google"], [/(^|\.)bing\.com$/, "Bing"], [/duckduckgo\.com$/, "DuckDuckGo"], [/(facebook|fb)\.(com|me)$/, "Facebook"],
  [/instagram\.com$/, "Instagram"], [/(whatsapp\.com|wa\.me)$/, "WhatsApp"], [/tiktok\.com$/, "TikTok"], [/(^|\.)(x|twitter)\.com$|^t\.co$/, "X"],
  [/linkedin\.com$|lnkd\.in$/, "LinkedIn"], [/youtube\.com$/, "YouTube"], [/chatgpt\.com$|openai\.com$/, "ChatGPT"], [/claude\.ai$/, "Claude"],
];

/** Where a visit came from, as a name only. Never the full address of the other page. */
export function sourceOf(referrer: string, ownHost: string, search = ""): string {
  const tagged = new URLSearchParams(search).get("utm_source") ?? new URLSearchParams(search).get("src");
  if (tagged && /^[A-Za-z0-9 .-]{1,40}$/.test(tagged)) return tagged.toLowerCase();
  try {
    const host = new URL(referrer).hostname.replace(/^www\./, "");
    if (host === ownHost.replace(/^www\./, "")) return "Direct";
    return KNOWN.find(([re]) => re.test(host))?.[1] ?? host;
  } catch { return "Direct"; }
}

/** Counts visits without cookies. Only daily totals reach the database; staff and robots are left out. */
export function VisitCounter() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  useEffect(() => {
    if (/^\/(admin|dashboard|auth|dev)(\/|$)/.test(path)) return;
    if (navigator.webdriver || /bot|crawl|spider|slurp|preview|lighthouse|headless/i.test(navigator.userAgent)) return;
    let source: string | undefined;
    try {
      if (!sessionStorage.getItem("fx_visit")) {
        sessionStorage.setItem("fx_visit", "1");
        source = sourceOf(document.referrer, location.hostname, location.search);
      }
    } catch { /* Storage blocked: count the page only. */ }
    supabase.rpc("track_visit", { _path: path, _source: source }).then(() => {}, () => {});
  }, [path]);
  return null;
}
