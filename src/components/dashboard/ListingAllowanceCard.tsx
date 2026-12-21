import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Crown, Gift } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useRoles } from "@/hooks/use-role";
import {
  FREE_LISTINGS, FREE_LISTING_DAYS, MONTHLY_PER_LISTING, MONTHLY_PLAN_LISTINGS, MONTHLY_PLAN_PRICE, day, listingAllowanceQuery,
} from "@/lib/listing-plan";

/** Tells an agent what they can still list without paying, and offers the monthly plan. */
export function ListingAllowanceCard({ compact = false }: { compact?: boolean }) {
  const { user } = useAuth();
  const { isAdmin } = useRoles();
  const { data } = useQuery(listingAllowanceQuery(user?.id));
  if (!data || isAdmin) return null;

  if (data.planUntil) {
    const left = Math.max(0, data.planLimit - data.planUsed);
    return (
      <div className="rounded-2xl border border-primary/30 bg-primary-soft p-4 flex items-start gap-3">
        <Crown className="h-5 w-5 text-primary mt-0.5 shrink-0" />
        <div className="text-sm">
          <p className="font-semibold">Monthly plan until {day(data.planUntil)}</p>
          <p className="text-muted-foreground">{data.planUsed} of {data.planLimit} new listings used this month, {left} left. Pay before that date to keep your listings live and get {data.planLimit} new ones.</p>
          {!compact && <Link to="/dashboard/upgrade" search={{ tier: "monthly", mode: "renew" }} className="mt-2 inline-flex text-primary font-semibold">Pay for next month</Link>}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-4 flex items-start gap-3">
      <Gift className="h-5 w-5 text-primary mt-0.5 shrink-0" />
      <div className="text-sm flex-1">
        <p className="font-semibold">
          {data.freeLeft > 0
            ? `${data.freeLeft} of ${FREE_LISTINGS} free listings left`
            : "Your free listings are used"}
        </p>
        <p className="text-muted-foreground">
          {data.freeLeft > 0 && `Each free listing stays live for ${FREE_LISTING_DAYS} days after approval. `}
          Then choose a package, or the monthly plan: KSh {MONTHLY_PLAN_PRICE.toLocaleString()} for {MONTHLY_PLAN_LISTINGS} new listings every month,
          about KSh {MONTHLY_PER_LISTING} per listing.
        </p>
        {!compact && (
          <Link to="/dashboard/upgrade" search={{ tier: "monthly" }} className="mt-2 inline-flex btn-primary btn-primary-hover text-sm !py-2">
            <Crown className="h-4 w-4" /> Get the monthly plan
          </Link>
        )}
      </div>
    </div>
  );
}
