import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAdminGuard } from "@/hooks/use-admin-guard";

export const Route = createFileRoute("/_authenticated/admin/visitors")({
  component: Visitors,
  head: () => ({ meta: [{ title: "Visitors — Foxwood Admin" }, { name: "robots", content: "noindex" }] }),
});

const RANGES = [[7, "Last 7 days"], [30, "Last 30 days"], [90, "Last 3 months"]] as const;
/** A day in Kenya, counted back from today. */
const dayAgo = (n: number) => new Date(Date.now() + 3 * 3600_000 - n * 86_400_000).toISOString().slice(0, 10);

function Visitors() {
  const { isAdmin, loading } = useAdminGuard();
  const [days, setDays] = useState<number>(7);
  const { data, isLoading, isError } = useQuery({
    queryKey: ["site-visits", days], enabled: isAdmin, refetchInterval: 60_000,
    queryFn: async () => {
      const rows: { day: string; kind: string; key: string; total: number }[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase.from("site_visits").select("day, kind, key, total").gte("day", dayAgo(days - 1)).order("day").order("kind").order("key").range(from, from + 999);
        if (error) throw error;
        rows.push(...(data ?? []));
        if (!data || data.length < 1000) return rows;
      }
    },
  });
  if (loading) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (!isAdmin) return null;

  const sum = (kind: string, day?: string) => (data ?? []).reduce((n, r) => (r.kind === kind && (!day || r.day === day) ? n + r.total : n), 0);
  const top = (kind: string, max: number) => {
    const m = new Map<string, number>();
    for (const r of data ?? []) if (r.kind === kind) m.set(r.key, (m.get(r.key) ?? 0) + r.total);
    return [...m].sort((a, b) => b[1] - a[1]).slice(0, max);
  };
  const perDay = Array.from({ length: days }, (_, i) => dayAgo(days - 1 - i)).map((d) => ({ d, n: sum("visit", d) }));
  const most = Math.max(1, ...perDay.map((x) => x.n));
  const label = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-KE", { day: "numeric", month: "short" });

  return (
    <div className="space-y-6">
      <header>
        <div className="inline-flex items-center gap-2 rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-primary"><Users className="h-3.5 w-3.5" /> Admin</div>
        <h1 className="mt-2 text-3xl font-bold">Visitors</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">How many times people came to Foxwood, where they came from and what they opened. Your own visits while signed in as admin, and known robots, are not counted. Counting started on 20 December 2026.</p>
      </header>
      <div className="flex flex-wrap gap-2">
        {RANGES.map(([n, text]) => <button key={n} type="button" aria-pressed={days === n} onClick={() => setDays(n)} className={`rounded-full border px-4 py-2 text-sm font-semibold ${days === n ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-primary/50"}`}>{text}</button>)}
      </div>
      {isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : isError ? <p className="text-sm text-destructive">The numbers did not load. Refresh the page to try again.</p> : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:max-w-md">
            <div className="rounded-2xl border border-border bg-card p-4"><p className="text-sm text-muted-foreground">Visits</p><p className="text-3xl font-bold text-primary">{sum("visit").toLocaleString()}</p></div>
            <div className="rounded-2xl border border-border bg-card p-4"><p className="text-sm text-muted-foreground">Pages opened</p><p className="text-3xl font-bold">{sum("page").toLocaleString()}</p></div>
          </div>
          <section className="rounded-2xl border border-border bg-card p-5">
            <h2 className="font-bold">Visits each day</h2>
            <div className="mt-4 flex h-36 items-end gap-px sm:gap-1" role="img" aria-label={`Visits each day: ${perDay.map((x) => `${label(x.d)} ${x.n}`).join(", ")}`}>
              {perDay.map((x) => (
                <div key={x.d} title={`${label(x.d)}: ${x.n}`} className="flex h-full min-w-0 flex-1 flex-col justify-end text-center">
                  {days === 7 && <span className="text-xs font-semibold">{x.n}</span>}
                  <div className="rounded-t bg-primary" style={{ height: x.n ? `${Math.max(3, (x.n / most) * 80)}%` : "1px" }} />
                </div>
              ))}
            </div>
            <div className="mt-2 flex justify-between text-xs text-muted-foreground"><span>{label(perDay[0].d)}</span><span>Today</span></div>
          </section>
          <div className="grid gap-4 lg:grid-cols-2">
            <TopList title="Where people came from" rows={top("source", 10)} empty="No visits yet." note="Direct means they typed the address, used the app, or opened a link from a place that does not say, which often includes WhatsApp." />
            <TopList title="Most opened pages" rows={top("page", 15)} empty="No pages yet." links />
          </div>
        </>
      )}
    </div>
  );
}

function TopList({ title, rows, empty, note, links }: { title: string; rows: [string, number][]; empty: string; note?: string; links?: boolean }) {
  return (
    <section className="min-w-0 rounded-2xl border border-border bg-card p-5">
      <h2 className="font-bold">{title}</h2>
      {rows.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">{empty}</p> : (
        <ul className="mt-2 divide-y divide-border text-sm">
          {rows.map(([k, n]) => <li key={k} className="flex justify-between gap-3 py-2">{links ? <a href={k} target="_blank" rel="noopener noreferrer" className="min-w-0 truncate hover:text-primary hover:underline">{k === "/" ? "Home page" : k}</a> : <span className="min-w-0 truncate">{k}</span>}<b>{n.toLocaleString()}</b></li>)}
        </ul>
      )}
      {note && <p className="mt-3 text-xs text-muted-foreground">{note}</p>}
    </section>
  );
}
