import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ShieldCheck, Star } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { VerificationChecksDialog } from "@/components/admin/VerificationChecksDialog";

type Listing = { id: string; title: string; property_type: string; status: string; verified?: boolean | null; is_featured?: boolean | null; featured_until?: string | null };

/** For admins only: verify any listing, and feature any live listing free of charge. */
export function AdminListingButtons({ listing }: { listing: Listing }) {
  const qc = useQueryClient();
  const [checking, setChecking] = useState(false);
  const { id, verified, is_featured: featured, featured_until: paidUntil } = listing;

  const feature = useMutation({
    mutationFn: async (on: boolean) => {
      // Featured by an admin: no payment and no end date.
      const { data, error } = await supabase.from("properties").update({ is_featured: on, featured: on, featured_until: null }).eq("id", id).select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("This listing could not be changed. Please refresh the page.");
    },
    onSuccess: (_d, on) => {
      toast.success(on ? "Listing featured. It stays featured until you remove it." : "Listing is no longer featured.");
      for (const k of ["admin-properties", "my-properties", "published-properties", "prop-min"]) qc.invalidateQueries({ queryKey: [k] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Could not save"),
  });

  const toggle = () => {
    if (featured && paidUntil && new Date(paidUntil) > new Date()
      && !confirm(`The owner paid for this until ${new Date(paidUntil).toLocaleDateString("en-KE", { day: "numeric", month: "long" })}. Remove it anyway?`)) return;
    feature.mutate(!featured);
  };

  return (
    <>
      <button type="button" onClick={() => setChecking(true)} title={verified ? "Verified. Press to see or change the checks" : "Tick what you have checked"}
        className={`btn-ghost !px-3 !py-2 text-xs ${verified ? "!bg-primary-soft text-primary" : ""}`}>
        <ShieldCheck className="h-4 w-4" /> {verified ? "Verified" : "Verify"}
      </button>
      {(listing.status === "published" || featured) && (
        <button type="button" onClick={toggle} disabled={feature.isPending} title={featured ? "Featured. Press to remove" : "Feature this listing free"}
          className={`btn-ghost !px-3 !py-2 text-xs disabled:opacity-60 ${featured ? "!bg-secondary/10 text-secondary" : ""}`}>
          <Star className={`h-4 w-4 ${featured ? "fill-current" : ""}`} /> {featured ? "Featured" : "Feature"}
        </button>
      )}
      <VerificationChecksDialog property={checking ? listing : null} onClose={() => setChecking(false)} />
    </>
  );
}
