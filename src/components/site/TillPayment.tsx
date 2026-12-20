import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Copy, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { TILL_NAME, TILL_NUMBER, isMpesaCode } from "@/lib/till";
import { getPaymentMode } from "@/lib/till-payments.functions";
import { SUPPORT_PHONE_DISPLAY } from "@/lib/support";

/** True when customers pay the till by hand. This is also assumed until the server has answered. */
export function useTillMode(): boolean {
  const load = useServerFn(getPaymentMode);
  const { data } = useQuery({ queryKey: ["payment-mode"], queryFn: () => load(), staleTime: 5 * 60_000 });
  return data?.mode !== "prompt";
}

/** Shows the till, then takes the M-Pesa code. Staff check the code before anything is switched on. */
export function TillPayment({ checkoutRequestId, amount, onSent }: { checkoutRequestId: string; amount: number; onSent?: () => void }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState("");
  const [problem, setProblem] = useState("");
  const kes = `KSh ${Number(amount).toLocaleString()}`;

  async function copy() {
    try { await navigator.clipboard.writeText(TILL_NUMBER); toast.success("Till number copied"); }
    catch { toast.error("Could not copy. Please type the number."); }
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setProblem("");
    if (!isMpesaCode(code)) { setProblem("The M-Pesa code has 10 letters and numbers, for example TLK4X7Y2Z1. Copy it from the M-Pesa message."); return; }
    setBusy(true);
    const { data, error } = await supabase.rpc("submit_till_code", { _checkout: checkoutRequestId, _code: code });
    setBusy(false);
    if (error) { setProblem(/fetch|network/i.test(error.message) ? "The code was not sent. Check your internet connection, then try again." : error.message); return; }
    setSent(data ?? code);
    onSent?.();
  }

  if (sent) {
    return (
      <div role="status" className="rounded-2xl bg-primary-soft p-5 text-center text-foreground">
        <CheckCircle2 className="mx-auto h-10 w-10 text-primary" />
        <p className="mt-2 font-bold">Thank you. We have your code {sent}</p>
        <p className="mt-1 text-sm">Foxwood will check the payment and email you when it is confirmed. You can close this page.</p>
        <button type="button" onClick={() => { setSent(""); }} className="mt-3 text-sm font-semibold text-primary underline">I typed the wrong code</button>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-primary/30 bg-card p-5 text-left text-foreground">
      <p className="font-bold">Pay {kes} with M-Pesa</p>
      <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm">
        <li>On your phone open M-Pesa, then <b>Lipa na M-Pesa</b>, then <b>Buy Goods and Services</b>.</li>
        <li>
          Enter till number
          <span className="mt-1 flex flex-wrap items-center gap-2">
            <b className="text-2xl tracking-wider text-primary">{TILL_NUMBER}</b>
            <button type="button" onClick={copy} className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-xs font-semibold hover:bg-muted"><Copy className="h-3.5 w-3.5" /> Copy</button>
          </span>
        </li>
        <li>Enter the amount <b>{kes}</b>.</li>
        <li>Check that the name is <b>{TILL_NAME}</b>, then enter your PIN on your phone.</li>
      </ol>
      <p className="mt-3 rounded-xl bg-primary-soft p-3 text-sm"><b>{TILL_NAME}</b> receives payments for Foxwood Properties Ltd, so that is the name you will see on M-Pesa.</p>
      <form onSubmit={send} className="mt-4">
        <label className="block text-sm font-semibold" htmlFor={`code-${checkoutRequestId}`}>5. Type the code from the M-Pesa message</label>
        <div className="mt-2 flex flex-wrap gap-2">
          <input id={`code-${checkoutRequestId}`} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="TLK4X7Y2Z1" autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={14}
            className="min-w-0 flex-1 basis-40 rounded-lg border border-border bg-field px-3 py-2.5 text-sm uppercase tracking-wider" />
          <button disabled={busy} className="btn-primary btn-primary-hover disabled:opacity-60">{busy && <Loader2 className="h-4 w-4 animate-spin" />} I have paid</button>
        </div>
        {problem && <p role="alert" className="mt-2 rounded-lg bg-destructive/10 p-2 text-sm text-destructive">{problem}</p>}
      </form>
      <p className="mt-3 text-xs text-muted-foreground">Never give your M-Pesa PIN to anyone, including Foxwood. Not ready yet? You can come back to this from Payment history in your dashboard. Help: {SUPPORT_PHONE_DISPLAY}</p>
    </div>
  );
}
