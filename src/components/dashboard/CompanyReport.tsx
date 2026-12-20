import { useQuery } from "@tanstack/react-query";
import { BarChart3 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

const ROWS = [["view", "Visits to your page"], ["call", "Pressed your phone number"], ["website", "Opened your website"], ["email", "Pressed your email"], ["enquiry", "Sent an enquiry"]] as const;
type Counts = Record<(typeof ROWS)[number][0], number>;

export function CompanyReport({ slug }: { slug: string }) {
  const { data, isError, isLoading } = useQuery({
    queryKey: ["company-report", slug],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("my_company_report", { _slug: slug });
      if (error) throw error;
      return data as unknown as { this_month: Counts; last_month: Counts };
    },
  });
  return (
    <section aria-labelledby="report" className="mt-6 rounded-2xl border border-border bg-card p-5">
      <h2 id="report" className="flex items-center gap-2 font-bold"><BarChart3 className="h-5 w-5 text-primary" /> Your visitors</h2>
      {isLoading ? <p className="mt-2 text-sm text-muted-foreground">Loading…</p>
        : isError || !data ? <p className="mt-2 text-sm text-destructive">The numbers did not load. Refresh the page to try again.</p> : (
        <table className="mt-3 w-full text-sm">
          <thead><tr className="text-xs text-muted-foreground"><th className="pb-2 text-left font-medium"><span className="sr-only">What visitors did</span></th><th className="pb-2 text-right font-medium">This month</th><th className="pb-2 pl-3 text-right font-medium">Last month</th></tr></thead>
          <tbody className="divide-y divide-border">
            {ROWS.map(([k, label]) => <tr key={k}><td className="py-2">{label}</td><td className="py-2 text-right text-base font-bold text-primary">{data.this_month[k]}</td><td className="py-2 pl-3 text-right text-muted-foreground">{data.last_month[k]}</td></tr>)}
          </tbody>
        </table>
      )}
      <p className="mt-3 text-xs text-muted-foreground">Your own visits are not counted. We email this report on the first day of each month to companies that paid for that month.</p>
    </section>
  );
}
