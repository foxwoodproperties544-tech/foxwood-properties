export interface AgentRecord {
  completed_transactions: number;
  total_leads: number;
  responded_leads: number;
  avg_response_hours: number | null;
  rating: number | null;
  reviews_count: number;
  verified: boolean;
}

/** Below these numbers a badge or a percentage says nothing yet, so none is shown. */
export const RULES = { deals: 5, customers: 5, fastHours: 4, reviews: 3, trustedRating: 4.5, keepRating: 4 } as const;

export type BadgeKey = "verified" | "fast" | "trusted" | "top";

/** Every badge must be earned from real customers. The number of listings never counts. */
export function earnedBadges(p: AgentRecord): BadgeKey[] {
  const out: BadgeKey[] = [];
  if (p.verified) out.push("verified");
  if (p.avg_response_hours != null && p.avg_response_hours <= RULES.fastHours && p.responded_leads >= RULES.customers) out.push("fast");
  if ((p.rating ?? 0) >= RULES.trustedRating && p.reviews_count >= RULES.reviews) out.push("trusted");
  if (p.verified && p.completed_transactions >= RULES.deals && (p.rating == null || p.rating >= RULES.keepRating)) out.push("top");
  return out;
}

/** Null until enough customers have written. */
export const responseRate = (p: AgentRecord) => (p.total_leads >= RULES.customers ? Math.round((p.responded_leads / p.total_leads) * 100) : null);
