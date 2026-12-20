import { supabase } from "@/integrations/supabase/client";

export type CompanyClickAction = "call" | "email" | "website" | "enquiry";

/**
 * Counts a press on a directory company's phone, email or website link.
 * The same link counts once per visit, and nothing about the visitor is sent.
 */
export function trackCompanyClick(company: string, action: CompanyClickAction) {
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
