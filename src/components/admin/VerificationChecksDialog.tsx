import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { fetchPropertyChecks, fetchVerificationCriteria, isLandType } from "@/lib/scoring";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** Admin: tick what has really been checked. The database turns the Verified badge on or off from these. */
export function VerificationChecksDialog({ property, onClose }: {
  property: { id: string; title: string; property_type: string } | null;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const id = property?.id ?? "";
  const land = isLandType(property?.property_type);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-checks", id],
    enabled: !!property,
    queryFn: async () => {
      const [criteria, checks] = await Promise.all([fetchVerificationCriteria(), fetchPropertyChecks(id)]);
      return {
        criteria: criteria.filter((c) => c.active && (!c.land_only || land)),
        passed: new Set(checks.filter((c) => c.passed).map((c) => c.criterion_key)),
      };
    },
  });

  const save = useMutation({
    mutationFn: async ({ key, passed }: { key: string; passed: boolean }) => {
      const { error } = await supabase.from("property_verification_checks").upsert(
        { property_id: id, criterion_key: key, passed, checked_by: user!.id, checked_at: new Date().toISOString() },
        { onConflict: "property_id,criterion_key" },
      );
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Saved");
      for (const k of ["admin-checks", "admin-properties", "my-properties", "published-properties", "verification-score"]) qc.invalidateQueries({ queryKey: [k] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Could not save"),
  });

  return (
    <Dialog open={!!property} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>What have you checked?</DialogTitle>
          <DialogDescription>
            {property?.title}. Tick only what you have really confirmed. The Verified badge appears once{" "}
            {land ? "ownership and the title deed are" : "ownership is"} ticked.
          </DialogDescription>
        </DialogHeader>
        {isLoading || !data ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          <ul className="space-y-1">
            {data.criteria.map((c) => (
              <li key={c.key}>
                <label className="flex cursor-pointer items-start gap-3 rounded-xl p-2 hover:bg-muted/60">
                  <input type="checkbox" className="mt-1 h-4 w-4 accent-primary" checked={data.passed.has(c.key)}
                    disabled={save.isPending} onChange={(e) => save.mutate({ key: c.key, passed: e.target.checked })} />
                  <span>
                    <span className="block text-sm font-semibold">{c.label}</span>
                    {c.explanation && <span className="block text-xs text-muted-foreground">{c.explanation}</span>}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
