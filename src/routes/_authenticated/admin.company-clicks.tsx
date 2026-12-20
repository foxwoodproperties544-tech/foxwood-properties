import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Building2, Mail } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { DIRECTORY_COMPANIES } from "@/lib/business-directory";

export const Route = createFileRoute("/_authenticated/admin/company-clicks")({
  component: CompanyClicks,
  head: () => ({ meta: [{ title: "Company clicks — Foxwood Admin" }, { name: "robots", content: "noindex" }] }),
});

const RANGES = [
  { days: 7, label: "Last 7 days" },
  { days: 30, label: "Last 30 days" },
  { days: 365, label: "Last 12 months" },
] as const;

/** First day of the range, as a Kenyan calendar date. */
function startDay(days: number) {
  return new Date(Date.now() + 3 * 3600_000 - (days - 1) * 86_400_000).toISOString().slice(0, 10);
}

function CompanyClicks() {
  const [days, setDays] = useState<number>(30);
  const sample = useMutation({
    mutationFn: async (company: string) => {
      const { error } = await supabase.rpc("admin_sample_company_report", { _company: company });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => toast.success("Sample report sent to your email."),
    onError: (e: Error) => toast.error(e.message),
  });
  const { data, isLoading, isError } = useQuery({
    queryKey: ["company-clicks", days],
    queryFn: async () => {
      const rows: { company: string; action: string; clicks: number }[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase
          .from("company_clicks").select("company, action, clicks")
          .gte("day", startDay(days))
          .order("day").order("company").order("action")
          .range(from, from + 999);
        if (error) throw error;
        rows.push(...(data ?? []));
        if (!data || data.length < 1000) return rows;
      }
    },
  });

  const count = (company: string, action: string) =>
    (data ?? []).reduce((n, r) => (r.company === company && r.action === action ? n + r.clicks : n), 0);
  const rows = DIRECTORY_COMPANIES.map((c) => {
    const view = count(c.name, "view");
    const call = count(c.name, "call");
    const website = count(c.name, "website");
    const email = count(c.name, "email");
    const enquiry = count(c.name, "enquiry");
    return { name: c.name, view, call, website, email, enquiry, total: call + website + email + enquiry };
  }).sort((a, b) => b.view + b.total - a.view - a.total);
  const total = rows.reduce((n, r) => n + r.total, 0);

  return (
    <div>
      <div className="inline-flex items-center gap-2 text-xs font-semibold text-primary bg-primary-soft rounded-full px-3 py-1">
        <Building2 className="h-3.5 w-3.5" /> Admin
      </div>
      <h1 className="text-3xl font-bold mt-2">Company clicks</h1>
      <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
        How often visitors opened a company's page, pressed its phone, website or email, or sent an enquiry. Each counts once per visit. Your own visits as admin are not counted. Page visits are counted from 20 December 2026.
      </p>

      <div className="mt-5 flex flex-wrap gap-2">
        {RANGES.map((r) => (
          <button key={r.days} type="button" onClick={() => setDays(r.days)} aria-pressed={days === r.days}
            className={`rounded-full border px-4 py-2 text-sm font-semibold ${days === r.days ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-primary/50"}`}>
            {r.label}
          </button>
        ))}
      </div>

      {isLoading && <p className="mt-6 text-sm text-muted-foreground">Loading…</p>}
      {isError && <p className="mt-6 text-sm text-destructive">The counts could not be loaded. Refresh the page to try again.</p>}
      {data && (
        <>
          <p className="mt-6 text-sm"><span className="text-3xl font-bold text-primary">{total.toLocaleString()}</span> {total === 1 ? "press" : "presses"} in total</p>
          <div className="mt-4 rounded-2xl border border-border bg-card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="text-left px-4 py-3">Company</th>
                  <th className="text-right px-3 py-3">Page visits</th>
                  <th className="text-right px-3 py-3">Presses</th>
                  <th className="text-right px-3 py-3">Phone</th>
                  <th className="text-right px-3 py-3">Website</th>
                  <th className="text-right px-3 py-3">Email</th>
                  <th className="text-right px-4 py-3">Enquiries</th>
                  <th aria-label="Sample report" className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((r) => (
                  <tr key={r.name}>
                    <td className="px-4 py-3 font-semibold">{r.name}</td>
                    <td className="px-3 py-3 text-right font-bold text-primary">{r.view}</td>
                    <td className="px-3 py-3 text-right font-bold">{r.total}</td>
                    <td className="px-3 py-3 text-right">{r.call}</td>
                    <td className="px-3 py-3 text-right">{r.website}</td>
                    <td className="px-3 py-3 text-right">{r.email}</td>
                    <td className="px-4 py-3 text-right">{r.enquiry}</td>
                    <td className="px-4 py-3 text-right"><button type="button" disabled={sample.isPending} onClick={() => sample.mutate(r.name)} aria-label={`Email me a sample report for ${r.name}`} className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-border px-3 py-1.5 text-xs font-semibold hover:bg-muted disabled:opacity-50"><Mail className="h-3.5 w-3.5" /> Email me a sample</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
