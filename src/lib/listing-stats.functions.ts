import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

/** Public totals for one live listing. Only counts leave the server, never who viewed or saved it. */
export const getListingStats = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ key: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: live } = await supabaseAdmin.from("properties").select("id").eq("id", data.key).eq("status", "published").maybeSingle();
    if (!live) return { views: 0, saves: 0 };
    const [views, saves] = await Promise.all([
      supabaseAdmin.from("property_views").select("id", { count: "exact", head: true }).eq("property_key", data.key),
      supabaseAdmin.from("favorites").select("id", { count: "exact", head: true }).eq("property_key", data.key),
    ]);
    return { views: views.count ?? 0, saves: saves.count ?? 0 };
  });

export const listingStatsQuery = (key: string) => ({
  queryKey: ["listing-stats", key],
  staleTime: 60_000,
  queryFn: () => getListingStats({ data: { key } }),
});
