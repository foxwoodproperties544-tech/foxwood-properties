import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Building2 } from "lucide-react";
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
    const call = count(c.name, "call");
    const website = count(c.name, "website");
    const email = count(c.name, "email");
    const enquiry = count(c.name, "enquiry");
    return { name: c.name, call, website, email, enquiry, total: call + website + email + enquiry };
  }).sort((a, b) => b.total - a.total);
  const total = rows.reduce((n, r) => n + r.total, 0);

  return (
    <div>
      <div className="inline-flex items-center gap-2 text-xs font-semibold text-primary bg-primary-soft rounded-full px-3 py-1">
        <Building2 className="h-3.5 w-3.5" /> Admin
      </div>
      <h1 className="text-3xl font-bold mt-2">Company clicks</h1>
      <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
        How often visitors pressed a company's phone, website or email, or sent an enquiry from its page. Each link counts once per visit. Your own presses as admin are not counted.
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
                  <th className="text-right px-3 py-3">Total</th>
                  <th className="text-right px-3 py-3">Phone</th>
                  <th className="text-right px-3 py-3">Website</th>
                  <th className="text-right px-3 py-3">Email</th>
                  <th className="text-right px-4 py-3">Enquiries</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((r) => (
                  <tr key={r.name}>
                    <td className="px-4 py-3 font-semibold">{r.name}</td>
                    <td className="px-3 py-3 text-right font-bold text-primary">{r.total}</td>
                    <td className="px-3 py-3 text-right">{r.call}</td>
                    <td className="px-3 py-3 text-right">{r.website}</td>
                    <td className="px-3 py-3 text-right">{r.email}</td>
                    <td className="px-4 py-3 text-right">{r.enquiry}</td>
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
