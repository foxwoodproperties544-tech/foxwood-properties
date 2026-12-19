import { createFileRoute, Link, Navigate, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Building2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useRoles } from "@/hooks/use-role";

export const Route = createFileRoute("/_authenticated/dashboard/become-agent")({
  component: BecomeAgent,
  head: () => ({ meta: [{ title: "Agent / Company account — Foxwood Properties" }, { name: "robots", content: "noindex" }] }),
});

/** Shown when a customer account asks for something only agents and companies use. */
function BecomeAgent() {
  const { isAgent, isAdmin, loading } = useRoles();
  const [company, setCompany] = useState("");
  const [saving, setSaving] = useState(false);
  const qc = useQueryClient();
  const navigate = useNavigate();

  if (loading) return <div className="container-page py-24 text-center text-sm text-muted-foreground">Loading…</div>;
  if (isAgent || isAdmin) return <Navigate to="/dashboard" replace />;

  async function confirm(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const { error } = await supabase.rpc("become_agent", { _company: company.trim() || undefined });
      if (error) throw error;
      await qc.refetchQueries({ queryKey: ["roles"] });
      toast.success("Your account is now an Agent / Company account.");
      navigate({ to: "/dashboard" });
    } catch (err: any) {
      toast.error(err?.message ?? "That did not work. Please try again.");
      setSaving(false);
    }
  }

  return (
    <div className="container-page py-12 max-w-lg">
      <div className="rounded-2xl border border-border bg-card p-6 shadow-soft">
        <Building2 className="h-8 w-8 text-primary" />
        <h1 className="mt-3 text-2xl font-bold">Switch to an Agent / Company account</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          You have a Customer account. To add and manage properties, switch it to an Agent / Company account. You keep the same email, password, favourites and messages.
        </p>
        <form onSubmit={confirm} className="mt-5 space-y-4">
          <div>
            <label htmlFor="company" className="text-xs font-semibold text-foreground/80">Company name (optional)</label>
            <input id="company" value={company} onChange={(e) => setCompany(e.target.value)} maxLength={120} autoComplete="organization"
              className="mt-1 w-full rounded-lg border border-border bg-field px-4 py-3 text-sm" />
          </div>
          <div className="flex flex-wrap gap-2">
            <button disabled={saving} className="btn-primary btn-primary-hover">{saving ? "Please wait..." : "Switch my account"}</button>
            <Link to="/dashboard/account" className="btn-ghost">Stay a customer</Link>
          </div>
        </form>
      </div>
    </div>
  );
}
