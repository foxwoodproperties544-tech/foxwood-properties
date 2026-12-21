import { createFileRoute, Link } from "@tanstack/react-router";
import { VerifiedTick } from "@/components/site/VerifiedBadge";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Check, Pencil, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAdminGuard } from "@/hooks/use-admin-guard";
import { companyBySlug } from "@/lib/business-directory";
import { POSITIONS, POSITION_KINDS } from "@/lib/company-positions";
import { COMPANY_OPTIONS, COMPANY_PAGE_PRICE, companyPagesQuery, mediaFor } from "@/lib/company-pages";

export const Route = createFileRoute("/_authenticated/admin/companies")({
  component: Companies,
  head: () => ({ meta: [{ title: "Companies — Foxwood Admin" }, { name: "robots", content: "noindex" }] }),
});

const day = (d: string) => new Date(d).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Nairobi" });
const price = `KSh ${COMPANY_PAGE_PRICE.toLocaleString()}`;

function Companies() {
  const { isAdmin, loading } = useAdminGuard();
  const qc = useQueryClient();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [codes, setCodes] = useState<Record<string, string>>({});

  const { data: claims = [] } = useQuery({
    queryKey: ["admin-claims"], enabled: isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.from("company_claims").select("*").eq("status", "pending").order("created_at");
      if (error) throw error;
      return data ?? [];
    },
  });
  const { data: managed = [] } = useQuery({
    queryKey: ["admin-company-pages"], enabled: isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_company_pages");
      if (error) throw error;
      return data ?? [];
    },
  });
  const { data: rows = [] } = useQuery(companyPagesQuery);
  const { data: positions = [] } = useQuery({
    queryKey: ["admin-company-positions"], enabled: isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.from("company_positions").select("id, slug, kind, amount, reference, starts_at, ends_at").gt("ends_at", new Date().toISOString()).order("starts_at");
      if (error) throw error;
      return data ?? [];
    },
  });

  const refresh = () => ["admin-claims", "admin-company-pages", "company-pages"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  const act = useMutation({
    mutationFn: async ({ run }: { run: () => PromiseLike<{ error: { message: string } | null }>; done: string }) => {
      const { error } = await run();
      if (error) throw new Error(error.message);
    },
    onSuccess: (_d, v) => { toast.success(v.done); refresh(); },
    onError: (e: Error) => toast.error(e.message),
  });

  if (loading) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (!isAdmin) return null;
  const card = "rounded-2xl border border-border bg-card p-5";
  const input = "min-w-0 flex-1 rounded-lg border border-border bg-field px-3 py-2 text-sm";

  return (
    <div className="space-y-8">
      <header>
        <div className="inline-flex items-center gap-2 rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-primary"><Building2 className="h-3.5 w-3.5" /> Admin</div>
        <h1 className="mt-2 text-3xl font-bold">Companies and claims</h1>
        <p className="mt-1 text-sm text-muted-foreground">Approve who manages a company, record payments, and add logos.</p>
      </header>

      <section>
        <h2 className="text-lg font-bold">Waiting for your answer ({claims.length})</h2>
        {claims.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No new requests.</p> : (
          <div className="mt-3 grid gap-3">
            {claims.map((c) => {
              const listed = companyBySlug(c.slug);
              return (
                <div key={c.id} className={card}>
                  <h3 className="font-semibold">{c.company}</h3>
                  <p className="mt-1 text-sm"><b>{c.contact_name}</b>, {c.job_title}. Phone <a className="text-primary underline" href={`tel:${c.phone}`}>{c.phone}</a>{c.work_email && <>, email {c.work_email}</>}</p>
                  {c.message && <p className="mt-2 whitespace-pre-line text-sm text-foreground/80">{c.message}</p>}
                  <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-slate-900">
                    <b>Check first.</b> {listed?.phone || listed?.email ? <>Call or email the company on the details we already have ({[listed.phone, listed.email].filter(Boolean).join(", ")}) and ask if {c.contact_name} works there.</> : "We have no phone for this company. Ask for a letter or certificate, or find the company's official number yourself."} Do not rely only on the number in this request.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <input aria-label={`Note to ${c.contact_name}`} placeholder="Note to the person (optional)" value={notes[c.id] ?? ""} onChange={(e) => setNotes({ ...notes, [c.id]: e.target.value })} className={input} />
                    <button disabled={act.isPending} onClick={() => act.mutate({ done: "Approved. They can now pay and manage the page.", run: () => supabase.rpc("decide_company_claim", { _id: c.id, _approve: true, _note: notes[c.id] || undefined }) })} className="btn-primary btn-primary-hover !py-2 text-sm"><Check className="h-4 w-4" /> Approve</button>
                    <button disabled={act.isPending} onClick={() => act.mutate({ done: "Request refused.", run: () => supabase.rpc("decide_company_claim", { _id: c.id, _approve: false, _note: notes[c.id] || undefined }) })} className="btn-ghost !py-2 text-sm text-destructive"><X className="h-4 w-4" /> Refuse</button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section>
        <h2 className="text-lg font-bold">Companies with a manager ({managed.length})</h2>
        {managed.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">None yet.</p> : (
          <div className="mt-3 grid gap-3">
            {managed.map((m) => (
              <div key={m.slug} className={card}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div><h3 className="font-semibold">{m.company}{m.verified && <VerifiedTick what="company" className="ml-2" />}</h3><p className="text-sm text-muted-foreground">{m.owner_name || "No name"}, {m.owner_email}</p></div>
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${m.active ? "bg-primary-soft text-primary" : "bg-amber-100 text-amber-900"}`}>{m.active ? `Paid until ${day(m.paid_until)}` : m.paid_until ? `Ended ${day(m.paid_until)}` : "Not paid yet"}</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <input aria-label={`Receipt code for ${m.company}`} placeholder="M-Pesa or bank receipt code" maxLength={40} value={codes[m.slug] ?? ""} onChange={(e) => setCodes({ ...codes, [m.slug]: e.target.value })} className={input} />
                  <button disabled={act.isPending || (codes[m.slug] ?? "").trim().length < 6} onClick={() => act.mutate({ done: "Payment recorded. One month added.", run: () => supabase.rpc("record_company_payment", { _slug: m.slug, _reference: codes[m.slug] }).then((r) => { if (!r.error) setCodes((x) => ({ ...x, [m.slug]: "" })); return r; }) })} className="btn-primary btn-primary-hover !py-2 text-sm disabled:opacity-50">Record {price}</button>
                  <button disabled={act.isPending} onClick={() => { if (m.verified || window.confirm(`Show ${m.company} as verified? Only do this after you have checked their company registration and licence papers.`)) act.mutate({ done: m.verified ? "Verified badge removed." : "Marked as verified.", run: () => supabase.from("company_pages").update({ verified: !m.verified }).eq("slug", m.slug) }); }} className="btn-ghost !py-2 text-sm">{m.verified ? "Remove verified badge" : "Mark as verified"}</button>
                  <button disabled={act.isPending} onClick={() => { if (window.confirm(`Remove ${m.owner_email} from ${m.company}? Any paid time left is lost.`)) act.mutate({ done: "Access removed.", run: () => supabase.from("company_pages").update({ owner_id: null }).eq("slug", m.slug) }); }} className="btn-ghost !py-2 text-sm text-destructive">Remove access</button>
                </div>
              </div>
            ))}
          </div>
        )}
        <p className="mt-2 text-xs text-muted-foreground">Record a payment only after the {price} is in your own M-Pesa or bank account. Never rely on a forwarded message.</p>
      </section>

      <section>
        <h2 className="text-lg font-bold">Paid positions</h2>
        <ul className="mt-3 divide-y divide-border rounded-2xl border border-border bg-card text-sm">
          {POSITION_KINDS.map((k) => {
            const held = positions.filter((p) => p.kind === k);
            return (
              <li key={k} className="p-3">
                <b>{POSITIONS[k].name}</b>, KSh {POSITIONS[k].price.toLocaleString()} a month
                {held.length === 0 ? <span className="block text-muted-foreground">Free</span>
                  : held.map((p) => <span key={p.id} className="block text-muted-foreground">{companyBySlug(p.slug)?.name ?? p.slug}, {day(p.starts_at)} to {day(p.ends_at)}, receipt {p.reference}</span>)}
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-xs text-muted-foreground">Companies buy these from their own page in the dashboard. You confirm each payment under Payments to check.</p>
      </section>

      <section>
        <h2 className="text-lg font-bold">All companies</h2>
        <p className="mt-1 text-sm text-muted-foreground">Add or change a logo, photos or contacts yourself.</p>
        <ul className="mt-3 divide-y divide-border rounded-2xl border border-border bg-card">
          {COMPANY_OPTIONS.map((c) => {
            const logo = mediaFor(c.name, rows.find((r) => r.slug === c.slug)).logo;
            return (
              <li key={c.slug} className="flex items-center gap-3 p-3 text-sm">
                {logo ? <img src={logo} alt="" className="h-9 w-9 rounded-lg border border-border bg-white object-contain" /> : <span className="grid h-9 w-9 place-items-center rounded-lg border border-dashed border-border text-muted-foreground"><Building2 className="h-4 w-4" /></span>}
                <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{c.name}</span>{!logo && <span className="text-xs text-secondary">No logo yet</span>}</span>
                <Link to="/dashboard/company-page" search={{ company: c.slug }} aria-label={`Edit ${c.name}`} className="btn-ghost !px-3 !py-2 text-xs"><Pencil className="h-3.5 w-3.5" /> Edit</Link>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
