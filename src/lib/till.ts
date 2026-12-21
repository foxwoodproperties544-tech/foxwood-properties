// How customers pay until Foxwood's own M-Pesa till is connected for automatic payments.
// To change the till, edit these two values. When live M-Pesa details are set on the server, this is no longer used.
import { POSITIONS, positionFromMarker } from "./company-positions";

export const TILL_NUMBER = "4233910";
/** The name M-Pesa shows the customer before they enter their PIN. */
export const TILL_NAME = "Kensly classics";

/** Payments made by hand to the till carry this mark in their request id. */
export const isTillPayment = (checkoutRequestId?: string | null) => !!checkoutRequestId?.startsWith("till-");

/** M-Pesa codes are 10 letters and numbers, starting with a letter. */
export const cleanMpesaCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
export const isMpesaCode = (s: string) => /^[A-Z][A-Z0-9]{9}$/.test(cleanMpesaCode(s));

/** What a payment is for, in plain words. */
export function paymentFor(t: { purpose: string; tier?: string | null }): string {
  if (t.tier === "company_page") return "Monthly plan with company page, 1 month";
  if (t.purpose === "upgrade_tier" && t.tier === "monthly") return "Monthly plan, 1 month";
  const position = positionFromMarker(t.tier);
  if (position) return `${POSITIONS[position].name}, 1 month`;
  if (t.tier === "agent_verification_sub") return "Verified badge, 30 days";
  return ({
    upgrade_tier: `Agent plan${t.tier ? ` (${t.tier})` : ""}`,
    listing_package: "Listing package",
    blog_submission: "Blog post",
    advertisement: "Advert",
    feature_listing: "Featured listing",
    verification_fee: "Property check",
  } as Record<string, string>)[t.purpose] ?? "Payment";
}
