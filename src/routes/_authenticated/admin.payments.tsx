import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Download, Wallet, X } from "lucide-react";
import { toast } from "sonner";
import { useAdminGuard } from "@/hooks/use-admin-guard";
import { decideTillPayment, listTillPayments } from "@/lib/till-payments.functions";
import { TILL_NAME, TILL_NUMBER, paymentFor } from "@/lib/till";

export const Route = createFileRoute("/_authenticated/admin/payments")({
  component: Payments,
  head: () => ({ meta: [{ title: "Payments to check — Foxwood Admin" }, { name: "robots", content: "noindex" }] }),
});

const when = (d: string) => new Date(d).toLocaleString("en-KE", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Nairobi" });
const kes = (n: number) => `KSh ${n.toLocaleString()}`;

function Payments() {
  const { isAdmin, loading } = useAdminGuard();
  const qc = useQueryClient();
  const list = useServerFn(listTillPayments);
  const decide = useServerFn(decideTillPayment);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const { data: rows = [], isLoading, error, refetch } = useQuery({ queryKey: ["till-payments"], enabled: isAdmin, queryFn: () => list(), refetchInterval: 60_000 });
  const act = useMutation({
    mutationFn: (v: { id: string; code: string; approve: boolean; note?: string }) => decide({ data: v }),
    onSuccess: (_d, v) => toast.success(v.approve ? "Confirmed. The customer's order is now active and we emailed them." : "Marked as not found. We told the customer."),
    onError: (e: Error) => toast.error(e.message),
    onSettled: () => qc.invalidateQueries({ queryKey: ["till-payments"] }),
  });

  if (loading) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (!isAdmin) return null;

  const waiting = rows.filter((r) => r.status === "pending");
  const paid = rows.filter((r) => r.status === "success");
  const refused = rows.filter((r) => r.status === "failed");

  function download() {
    // A leading quote stops a spreadsheet from running text that looks like a formula.
    const cell = (v: unknown) => { const s = String(v ?? ""); return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
    const csv = [["Confirmed", "Amount KSh", "M-Pesa code", "Customer", "Phone", "For", "About"], ...paid.map((r) => [when(r.decidedAt), r.amount, r.code, r.name, r.phone, paymentFor(r), r.about])]
      .map((l) => l.map(cell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = "foxwood-payments.csv"; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="space-y-8">
      <header>
        <div className="inline-flex items-center gap-2 rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-primary"><Wallet className="h-3.5 w-3.5" /> Admin</div>
        <h1 className="mt-2 text-3xl font-bold">Payments to check</h1>
        <p className="mt-1 text-sm text-muted-foreground">Customers pay till {TILL_NUMBER} ({TILL_NAME}) and send the M-Pesa code here.</p>
        <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-slate-900"><b>Before you press Confirm:</b> open the till's own M-Pesa messages or statement and find the same code and the same amount. Never rely on a screenshot or a forwarded message.</p>
      </header>

      <section>
        <h2 className="text-lg font-bold">Waiting for you ({waiting.length})</h2>
        {error ? <p role="alert" className="mt-2 text-sm text-destructive">The payments did not load. <button onClick={() => void refetch()} className="font-semibold underline">Try again</button></p>
          : isLoading ? <p className="mt-2 text-sm text-muted-foreground">Loading…</p>
          : waiting.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Nothing to check now. We email you when a customer sends a code.</p> : (
          <div className="mt-3 grid gap-3">
            {waiting.map((r) => (
              <article key={r.id} className="rounded-2xl border border-border bg-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-2xl font-bold">{kes(r.amount)}</p>
                    <p className="mt-1 text-sm">Code <b className="select-all tracking-wider text-primary">{r.code}</b></p>
                  </div>
                  <p className="text-xs text-muted-foreground">{when(r.sentAt)}</p>
                </div>
                <p className="mt-2 text-sm"><b>{r.name}</b>, <a href={`tel:+${r.phone}`} className="text-primary underline">+{r.phone}</a></p>
                <p className="text-sm text-muted-foreground">{paymentFor(r)}{r.about ? `: ${r.about}` : ""}</p>
                {r.repeated && <p className="mt-2 rounded-lg bg-destructive/10 p-2 text-sm font-medium text-destructive">This code was sent for more than one payment. Only one of them can be real.</p>}
                <div className="mt-4 flex flex-wrap gap-2">
                  <button disabled={act.isPending} onClick={() => { if (window.confirm(`Did you find ${r.code} for ${kes(r.amount)} in the till?`)) act.mutate({ id: r.id, code: r.code, approve: true }); }} className="btn-primary btn-primary-hover !py-2 text-sm disabled:opacity-60"><Check className="h-4 w-4" /> Confirm payment</button>
                  <input aria-label={`Message to ${r.name}`} placeholder="Message if not found (optional)" maxLength={300} value={notes[r.id] ?? ""} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} className="min-w-0 flex-1 basis-48 rounded-lg border border-border bg-field px-3 py-2 text-sm" />
                  <button disabled={act.isPending} onClick={() => act.mutate({ id: r.id, code: r.code, approve: false, note: notes[r.id]?.trim() || undefined })} className="btn-ghost !py-2 text-sm text-destructive disabled:opacity-60"><X className="h-4 w-4" /> Not found</button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold">Confirmed ({paid.length}), {kes(paid.reduce((s, r) => s + r.amount, 0))}</h2>
          {paid.length > 0 && <button onClick={download} className="btn-ghost !py-2 text-sm"><Download className="h-4 w-4" /> Download for your accountant</button>}
        </div>
        {paid.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">None yet.</p> : (
          <ul className="mt-3 divide-y divide-border rounded-2xl border border-border bg-card">
            {paid.map((r) => <li key={r.id} className="flex flex-wrap justify-between gap-2 p-3 text-sm"><span><b>{kes(r.amount)}</b>, {r.code}, {r.name}<span className="block text-xs text-muted-foreground">{paymentFor(r)}{r.about ? `: ${r.about}` : ""}</span></span><span className="text-xs text-muted-foreground">{when(r.decidedAt)}</span></li>)}
          </ul>
        )}
      </section>

      {refused.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer font-semibold">Not found ({refused.length})</summary>
          <ul className="mt-2 space-y-1 text-muted-foreground">{refused.map((r) => <li key={r.id}>{kes(r.amount)}, {r.code}, {r.name}, {when(r.decidedAt)}</li>)}</ul>
        </details>
      )}
    </div>
  );
}
