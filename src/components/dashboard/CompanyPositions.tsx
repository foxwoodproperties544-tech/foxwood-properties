import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Crown, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { TillPayment, useTillMode } from "@/components/site/TillPayment";
import { POSITIONS, POSITION_KINDS, type PositionKind } from "@/lib/company-positions";
import { startCompanyPosition } from "@/lib/company-billing.functions";
import { getPaymentStatus } from "@/lib/payments.functions";
import { isTillPayment } from "@/lib/till";

const day = (d: string) => new Date(d).toLocaleDateString("en-KE", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Nairobi" });

/** Lets a company pay for a place at the top of the directory. */
export function CompanyPositions({ slug }: { slug: string }) {
  const qc = useQueryClient();
  const tillMode = useTillMode();
  const start = useServerFn(startCompanyPosition);
  const status = useServerFn(getPaymentStatus);
  const [kind, setKind] = useState<PositionKind | null>(null);
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState<string | null>(null);
  const { data: offers, isError, isLoading } = useQuery({
    queryKey: ["position-offers", slug],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("company_position_offers", { _slug: slug });
      if (error) throw error;
      return data ?? [];
    },
  });

  useEffect(() => {
    if (!waiting || isTillPayment(waiting)) return;
    const started = Date.now();
    const t = setInterval(async () => {
      const r = await status({ data: { checkoutRequestId: waiting } }).catch(() => null);
      if (r?.status === "success") {
        toast.success("Payment received.");
        qc.invalidateQueries({ queryKey: ["position-offers"] });
        qc.invalidateQueries({ queryKey: ["company-positions"] });
        setWaiting(null); setKind(null);
      } else if ((r && r.status !== "pending") || Date.now() - started > 150_000) {
        toast(r?.result_desc ?? "We have not heard from M-Pesa yet. If you paid, we will email you.");
        setWaiting(null);
      }
    }, 3000);
    return () => clearInterval(t);
  }, [waiting, status, qc]);

  async function pay(e: React.FormEvent) {
    e.preventDefault();
    if (!kind) return;
    setBusy(true);
    try { setWaiting((await start({ data: { slug, kind, phone: phone.trim() } })).checkoutRequestId); }
    catch (err: any) { toast.error(err?.message ?? "The payment could not start."); qc.invalidateQueries({ queryKey: ["position-offers"] }); }
    finally { setBusy(false); }
  }

  return (
    <section id="positions" aria-labelledby="positions-title" className="mt-6 scroll-mt-24 rounded-2xl border border-amber-300 bg-card p-5">
      <h2 id="positions-title" className="flex items-center gap-2 font-bold"><Crown className="h-5 w-5 text-amber-600" /> Be seen first</h2>
      <p className="mt-1 text-sm text-muted-foreground">Pay for one month at a time. Your company is marked as Sponsored, so visitors know it is a paid position.</p>
      {isLoading ? <p className="mt-3 text-sm text-muted-foreground">Loading…</p>
        : isError ? <p className="mt-3 text-sm text-destructive">The positions did not load. Refresh the page to try again.</p> : (
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {POSITION_KINDS.map((k) => {
            const p = POSITIONS[k];
            const o = offers?.find((x) => x.kind === k);
            const blocked = !!o?.taken_until || !!o?.held;
            return (
              <li key={k} className={`flex flex-col rounded-xl border-2 p-4 ${kind === k ? "border-primary bg-primary-soft" : "border-border"}`}>
                <div className="flex items-start justify-between gap-2"><h3 className="font-bold">{p.name}</h3><span className="shrink-0 font-bold text-primary">KSh {p.price.toLocaleString()}</span></div>
                <p className="mt-1 text-sm text-muted-foreground">{p.blurb}</p>
                {o?.mine_until && <p className="mt-2 text-sm font-semibold text-primary">Yours until {day(o.mine_until)}</p>}
                {o?.taken_until && <p className="mt-2 text-sm">{o.mine_until ? "Booked by another company after that" : "Taken"} until {day(o.taken_until)}</p>}
                {!o?.taken_until && o?.held && <p className="mt-2 text-sm">Another company has just paid for this. We are checking it.</p>}
                <div className="mt-auto pt-3">
                  <button type="button" disabled={blocked || !!(waiting && !isTillPayment(waiting))} aria-pressed={kind === k} onClick={() => { setKind(k); setWaiting(null); }}
                    className="btn-ghost w-full justify-center !py-2 text-sm disabled:opacity-50">{blocked ? "Not available" : o?.mine_until ? "Add a month" : kind === k ? "Chosen" : "Choose"}</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {kind && (isTillPayment(waiting)
        ? <div className="mt-4"><TillPayment key={waiting} checkoutRequestId={waiting!} amount={POSITIONS[kind].price} /></div>
        : waiting ? <p className="mt-4 flex items-center gap-2 text-sm font-semibold"><Loader2 className="h-4 w-4 animate-spin" /> Check your phone and enter your M-Pesa PIN…</p> : (
          <form onSubmit={pay} className="mt-4 flex flex-wrap gap-2">
            <input required type="tel" aria-label={`M-Pesa phone number for ${POSITIONS[kind].name}`} placeholder={tillMode ? "M-Pesa number you will pay with" : "M-Pesa number, 07…"} value={phone} onChange={(e) => setPhone(e.target.value)} className="min-w-0 flex-1 basis-56 rounded-full border border-border bg-background px-4 py-2.5 text-sm" />
            <button disabled={busy} className="btn-primary btn-primary-hover">{busy ? "Starting…" : `Pay KSh ${POSITIONS[kind].price.toLocaleString()} for ${POSITIONS[kind].name}`}</button>
          </form>
        ))}
    </section>
  );
}
