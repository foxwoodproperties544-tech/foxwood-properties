import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, CheckCircle2, Clock } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { companyBySlug } from "@/lib/business-directory";
import { COMPANY_OPTIONS, COMPANY_PAGE_PRICE } from "@/lib/company-pages";

export const Route = createFileRoute("/_authenticated/dashboard/claim-company")({
  validateSearch: (s: Record<string, unknown>): { company?: string } => ({
    company: typeof s.company === "string" && companyBySlug(s.company) ? s.company : undefined,
  }),
  component: ClaimCompany,
  head: () => ({ meta: [{ title: "Claim your business — Foxwood Properties" }, { name: "robots", content: "noindex" }] }),
});

function ClaimCompany() {
  const search = Route.useSearch();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [slug, setSlug] = useState(search.company ?? "");
  const [form, setForm] = useState({ name: "", job: "", phone: "", email: "", message: "" });
  const [saving, setSaving] = useState(false);

  const { data: claims = [], isLoading } = useQuery({
    queryKey: ["my-company-claims", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("company_claims")
        .select("id, slug, company, status, decision_note, created_at").eq("user_id", user!.id).order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const latest = claims.find((c) => c.slug === slug);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const company = companyBySlug(slug);
    if (!company) { toast.error("Choose your company from the list."); return; }
    setSaving(true);
    const { error } = await supabase.rpc("submit_company_claim", {
      _slug: slug, _company: company.name, _name: form.name, _job: form.job, _phone: form.phone,
      _email: form.email || undefined, _message: form.message || undefined,
    });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Sent. We will check it and email you.");
    qc.invalidateQueries({ queryKey: ["my-company-claims"] });
  }

  const input = "mt-1 w-full rounded-lg border border-border bg-field px-4 py-3 text-sm outline-none focus:border-primary";
  const label = "text-xs font-semibold text-foreground/80";
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div className="container-page max-w-2xl py-10">
      <h1 className="text-3xl font-bold">Claim your business</h1>
      <p className="mt-2 text-sm text-muted-foreground">Get control of your company's page on Foxwood.</p>

      <ol className="mt-6 grid gap-3 sm:grid-cols-3">
        {[["1", "Tell us who you are", "Fill in the form below."], ["2", "We check it", "We may call the company to confirm."], ["3", "Pay and manage", `KSh ${COMPANY_PAGE_PRICE.toLocaleString()} for each month you manage the page.`]].map(([n, t, d]) => (
          <li key={n} className="rounded-2xl border border-border bg-card p-4">
            <span className="grid h-7 w-7 place-items-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{n}</span>
            <p className="mt-2 text-sm font-semibold">{t}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">{d}</p>
          </li>
        ))}
      </ol>

      <div className="mt-6 rounded-2xl border border-border bg-card p-5 sm:p-6">
        <label htmlFor="company" className={label}>Company</label>
        <select id="company" value={slug} onChange={(e) => setSlug(e.target.value)} className={input}>
          <option value="">Choose your company…</option>
          {COMPANY_OPTIONS.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
        </select>

        {isLoading ? <p className="mt-6 text-sm text-muted-foreground">Loading…</p>
          : latest?.status === "pending" ? (
            <div className="mt-6 flex gap-3 rounded-xl bg-primary-soft p-4 text-sm"><Clock className="h-5 w-5 shrink-0 text-primary" /><p><b>We are checking your request for {latest.company}.</b> We will email you when it is done.</p></div>
          ) : latest?.status === "approved" ? (
            <div className="mt-6 flex gap-3 rounded-xl bg-primary-soft p-4 text-sm"><CheckCircle2 className="h-5 w-5 shrink-0 text-primary" /><p><b>Approved.</b> <Link to="/dashboard/company-page" search={{ company: slug }} className="font-semibold text-primary underline">Open your company page</Link></p></div>
          ) : (
            <form onSubmit={submit} className="mt-5 space-y-4">
              {latest?.status === "rejected" && <p className="rounded-xl border border-secondary/40 bg-secondary/10 p-3 text-sm">We could not approve your last request{latest.decision_note ? `: ${latest.decision_note}` : "."} You can send a new one.</p>}
              <div className="grid gap-4 sm:grid-cols-2">
                <div><label htmlFor="name" className={label}>Your full name</label><input id="name" required minLength={2} maxLength={100} autoComplete="name" value={form.name} onChange={set("name")} className={input} /></div>
                <div><label htmlFor="job" className={label}>Your job at the company</label><input id="job" required minLength={2} maxLength={100} value={form.job} onChange={set("job")} placeholder="Director, marketing manager…" className={input} /></div>
                <div><label htmlFor="phone" className={label}>Phone number</label><input id="phone" required type="tel" minLength={7} maxLength={30} autoComplete="tel" value={form.phone} onChange={set("phone")} className={input} /></div>
                <div><label htmlFor="email" className={label}>Company email (optional)</label><input id="email" type="email" maxLength={255} value={form.email} onChange={set("email")} placeholder="you@company.co.ke" className={input} /></div>
              </div>
              <div><label htmlFor="message" className={label}>Anything that helps us check (optional)</label><textarea id="message" rows={3} maxLength={1000} value={form.message} onChange={set("message")} className={input} /></div>
              <button disabled={saving || !slug} className="btn-primary btn-primary-hover w-full justify-center disabled:opacity-50"><BadgeCheck className="h-4 w-4" /> {saving ? "Sending…" : "Send my request"}</button>
              <p className="text-xs text-muted-foreground">Sending a request is free. You pay only after we approve it.</p>
            </form>
          )}
      </div>
    </div>
  );
}
