import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface ListingOwner {
  /** Company name when there is one, otherwise the person's name. */
  name: string;
  logo: string | null;
  /** Foxwood staff checked this agent. */
  verified: boolean;
}

// Cards on one page ask for their owners together, in a single request.
let waiting = new Map<string, ((o: ListingOwner | null) => void)[]>();

async function flush() {
  const batch = waiting;
  waiting = new Map();
  const { data } = await supabase
    .from("public_profiles").select("id, full_name, company_name, avatar_url, verified").in("id", [...batch.keys()]);
  const byId = new Map((data ?? []).map((p) => [p.id, p]));
  for (const [id, done] of batch) {
    const p = byId.get(id);
    const name = p?.company_name?.trim() || p?.full_name?.trim();
    done.forEach((f) => f(name ? { name, logo: p?.avatar_url || null, verified: !!p?.verified } : null));
  }
}

function load(id: string): Promise<ListingOwner | null> {
  return new Promise((resolve) => {
    if (waiting.size === 0) setTimeout(flush, 20);
    waiting.set(id, [...(waiting.get(id) ?? []), resolve]);
  });
}

/** Public name and logo of the agent or company that posted a property. */
export function useListingOwner(ownerId?: string) {
  return useQuery({
    queryKey: ["listing-owner", ownerId],
    enabled: !!ownerId,
    staleTime: 5 * 60_000,
    queryFn: () => load(ownerId!),
  });
}
