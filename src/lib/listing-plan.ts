// How agents and companies pay for listings:
// - 2 free listings once after joining, each live for 10 days;
// - then listing packages, or the monthly plan (KSh 3,000 for 15 new listings per paid month, kept live while paid;
//   it also unlocks a company page). A 16th listing in the same month is paid with a package.
// The database (start_listing, enforce_listing_quota) decides; this file only explains it on screen.
import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const FREE_LISTINGS = 2;
export const FREE_LISTING_DAYS = 10;
export const MONTHLY_PLAN_SLUG = "monthly";
export const MONTHLY_PLAN_PRICE = 3000;
export const MONTHLY_PLAN_LISTINGS = 15;
/** KSh per listing for a 30-day month on the monthly plan when all 15 are used. */
export const MONTHLY_PER_LISTING = Math.round(MONTHLY_PLAN_PRICE / MONTHLY_PLAN_LISTINGS);

/** What one listing costs for 30 days with a package, so it can be set against the monthly plan. */
export function perListingMonth(p: { price: number | string; max_listings: number; duration_days: number }) {
  const listings = Math.max(1, Number(p.max_listings));
  const days = Math.max(1, Number(p.duration_days));
  return Math.round((Number(p.price) / listings / days) * 30);
}

/** Cheapest and dearest monthly cost of one listing across the paid packages, or null when there are none. */
export function packageRange(pkgs: { price: number | string; max_listings: number; duration_days: number }[] | undefined) {
  const costs = (pkgs ?? []).filter((p) => Number(p.price) > 0).map(perListingMonth);
  return costs.length ? { min: Math.min(...costs), max: Math.max(...costs) } : null;
}

export interface ListingAllowance {
  freeLeft: number;
  planUntil: string | null;
  planUsed: number;
  planLimit: number;
}

export const listingAllowanceQuery = (userId?: string) =>
  queryOptions({
    queryKey: ["listing-allowance", userId],
    enabled: !!userId,
    queryFn: async (): Promise<ListingAllowance> => {
      const { data, error } = await supabase.rpc("my_listing_allowance");
      if (error) throw error;
      const a = (data ?? {}) as any;
      return {
        freeLeft: Number(a.free_left ?? 0),
        planUntil: a.plan_until ?? null,
        planUsed: Number(a.plan_used ?? 0),
        planLimit: Number(a.plan_limit ?? MONTHLY_PLAN_LISTINGS),
      };
    },
  });

export type StartResult = "package" | "monthly" | "free_start" | "needs_payment";

/** Sends a listing for approval with whatever already pays for it. "needs_payment" means: open the payment page. */
export async function startListing(propertyId: string): Promise<StartResult> {
  const { data, error } = await supabase.rpc("start_listing", { _property: propertyId });
  if (error) throw error;
  return data as StartResult;
}

export function startMessage(r: StartResult): string {
  if (r === "free_start") return `Sent for approval as a free listing. It stays live for ${FREE_LISTING_DAYS} days after we approve it.`;
  if (r === "monthly") return "Sent for approval on your monthly plan.";
  if (r === "package") return "Sent for approval. Your package already covers it.";
  return "Choose how to pay for this listing.";
}

export const day = (d: string) =>
  new Date(d).toLocaleDateString("en-KE", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Nairobi" });
