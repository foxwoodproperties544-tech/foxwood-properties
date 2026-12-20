import { supabase } from "@/integrations/supabase/client";

export type CompanyClickAction = "view" | "call" | "email" | "website" | "enquiry";

/**
 * Counts a visit to a company's page, or a press on its phone, email or website link.
 * The same thing counts once per visit, and nothing about the visitor is sent.
 */
export function trackCompanyClick(company: string, action: CompanyClickAction) {
  // Search engines and other robots also open pages. They are not visitors.
  if (navigator.webdriver || /bot|crawl|spider|slurp|preview|lighthouse|headless/i.test(navigator.userAgent)) return;
  try {
    const key = `fx_cc:${company}:${action}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
  } catch {
    /* Storage can be blocked; still count the press. */
  }
  // The request is only sent once .then() is called.
  supabase.rpc("track_company_click", { _company: company, _action: action }).then(() => {}, () => {});
}
