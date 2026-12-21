import { createFileRoute, Link, useNavigate, useParams } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { listActivePackages, startPackagePayment } from "@/lib/packages.functions";
import { getPaymentStatus } from "@/lib/payments.functions";
import { isTillPayment } from "@/lib/till";
import { getMyPackageSlots, usePackageSlotForListing } from "@/lib/till-payments.functions";
import { TillPayment, useTillMode } from "@/components/site/TillPayment";
import { toast } from "sonner";
import { Check, Crown, Loader2, Star, Phone, ShieldCheck, Sparkles } from "lucide-react";
import { SupportBanner } from "@/components/site/SupportBanner";
import { MpesaModal } from "@/components/site/MpesaModal";
import { startTierUpgrade } from "@/lib/payments.functions";
import {
  FREE_LISTING_DAYS, MONTHLY_PER_LISTING, MONTHLY_PLAN_LISTINGS, MONTHLY_PLAN_PRICE, MONTHLY_PLAN_SLUG,
  day, listingAllowanceQuery, packageRange, perListingMonth, startListing, startMessage,
} from "@/lib/listing-plan";

export const Route = createFileRoute("/_authenticated/dashboard/pay/$id")({
  component: PayForListing,
  head: () => ({ meta: [{ title: "Pay for your listing — Foxwood Properties" }, { name: "robots", content: "noindex" }] }),
});

function Row({ ok, label }: { ok: boolean; label: string }) {
  return (
    <div className={`flex items-center gap-2 text-sm ${ok ? "text-foreground" : "text-muted-foreground/50 line-through"}`}>
      <Check className={`h-4 w-4 ${ok ? "text-primary" : "text-muted-foreground/40"}`} /> {label}
    </div>
  );
}

function PayForListing() {
  const { id } = useParams({ from: "/_authenticated/dashboard/pay/$id" });
  const { user } = useAuth();
  const nav = useNavigate();
  const start = useServerFn(startPackagePayment);
  const check = useServerFn(getPaymentStatus);
  const [selected, setSelected] = useState<string | null>(null);
  const [phone, setPhone] = useState("");
  const [pending, setPending] = useState<string | null>(null); // checkout id
  const [polling, setPolling] = useState(false);
  const tillMode = useTillMode();

  const { data: prop } = useQuery({
    queryKey: ["prop-for-pay", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("properties").select("id,title,status,owner_id,contact_phone").eq("id", id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  // Packages already paid for that still have room for this property.
  const slotsFn = useServerFn(getMyPackageSlots);
  const useSlotFn = useServerFn(usePackageSlotForListing);
  const [covering, setCovering] = useState(false);
  const { data: slots = [] } = useQuery({ queryKey: ["package-slots", user?.id], enabled: !!user, queryFn: () => slotsFn() });
  async function cover(txnId: string) {
    setCovering(true);
    try {
      await useSlotFn({ data: { propertyId: id, txnId } });
      toast.success("Listing sent for approval. Nothing to pay.");
      nav({ to: "/dashboard" });
    } catch (e: any) { toast.error(e?.message ?? "Could not use this package"); }
    finally { setCovering(false); }
  }

  // Free listings left, or a monthly plan with room, send the listing for approval without paying.
  const qc = useQueryClient();
  const { data: allowance } = useQuery(listingAllowanceQuery(user?.id));
  const planRoom = allowance?.planUntil ? allowance.planLimit - allowance.planUsed : 0;
  const [planPay, setPlanPay] = useState(false);
  const tierFn = useServerFn(startTierUpgrade);
  async function useAllowance() {
    setCovering(true);
    try {
      const r = await startListing(id);
      qc.invalidateQueries({ queryKey: ["listing-allowance"] });
      if (r === "needs_payment") { toast.error("Nothing left to cover this listing. Please choose a package or the monthly plan."); return; }
      toast.success(startMessage(r));
      nav({ to: "/dashboard" });
    } catch (e: any) { toast.error(e?.message ?? "Could not send this listing"); }
    finally { setCovering(false); }
  }

  const { data: pkgs, isLoading } = useQuery({
    queryKey: ["active-packages"],
    queryFn: () => listActivePackages(),
  });

  const range = packageRange(pkgs as any);
  const activePkg = pkgs?.find((p: any) => p.id === selected);

  async function pay() {
    if (!activePkg) return toast.error("Pick a package");
    if (!phone && Number(activePkg.price) > 0) return toast.error("Enter your M-Pesa phone number");
    try {
      const res: any = await start({ data: { propertyId: id, packageId: activePkg.id, phone: phone || "0700000000" } });
      if (res.free) {
        toast.success("Listing submitted for admin review");
        nav({ to: "/dashboard" });
        return;
      }
      if (isTillPayment(res.checkoutRequestId)) { setPending(res.checkoutRequestId); return; }
      toast.success(res.customerMessage ?? "Check your phone to approve the payment");
      setPending(res.checkoutRequestId);
      setPolling(true);
      const iv = setInterval(async () => {
        const st: any = await check({ data: { checkoutRequestId: res.checkoutRequestId } });
        if (!st) return;
        if (st.status === "success") {
          clearInterval(iv);
          setPolling(false);
          toast.success("Payment received — your listing is now awaiting admin review");
          nav({ to: "/dashboard" });
        } else if (st.status === "failed" || st.status === "cancelled") {
          clearInterval(iv);
          setPolling(false);
          toast.error(st.result_desc ?? "Payment failed");
        }
      }, 4000);
      setTimeout(() => { clearInterval(iv); setPolling(false); }, 120_000);
    } catch (e: any) { toast.error(e.message ?? "Payment failed"); }
  }

  if (!user) return null;
  if (prop && prop.owner_id !== user.id) {
    return <div className="text-sm text-destructive">This isn't your property.</div>;
  }

  return (
    <div className="max-w-6xl mx-auto">
      <div className="mb-4">
        <SupportBanner context="payment" whatsappMessage="Hello Foxwood Properties, I need help completing a listing payment." />
      </div>
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-primary bg-primary-soft rounded-full px-3 py-1">
            <Sparkles className="h-3.5 w-3.5" /> Publish your listing
          </div>
          <h1 className="text-3xl font-bold mt-2">Choose how to pay for this listing</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {prop?.title ? <>For <span className="font-medium text-foreground">{prop.title}</span>. </> : null}
            Payment unlocks admin review — once approved your property goes live.
          </p>
        </div>
        <Link to="/dashboard" className="btn-ghost text-sm self-start">Save & do this later</Link>
      </div>

      {(planRoom > 0 || (allowance?.freeLeft ?? 0) > 0) && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary-soft p-5">
          <div>
            <p className="font-bold">{planRoom > 0 ? `Your monthly plan has ${planRoom} new ${planRoom === 1 ? "listing" : "listings"} left this month` : `You have ${allowance!.freeLeft} free ${allowance!.freeLeft === 1 ? "listing" : "listings"} left`}</p>
            <p className="text-sm text-muted-foreground">{planRoom > 0 ? `Plan paid until ${day(allowance!.planUntil!)}.` : `Free listings stay live for ${FREE_LISTING_DAYS} days after approval.`} Nothing to pay.</p>
          </div>
          <button type="button" disabled={covering} onClick={useAllowance} className="btn-primary btn-primary-hover disabled:opacity-60">{covering && <Loader2 className="h-4 w-4 animate-spin" />} Use it for this property</button>
        </div>
      )}

      {!allowance?.planUntil && (
        <div className="mt-6 rounded-2xl border-2 border-primary bg-card p-5 md:p-6 shadow-lg">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <span className="text-[10px] uppercase font-bold text-primary bg-primary-soft px-2 py-0.5 rounded-full">Best value</span>
              <h2 className="mt-2 text-xl font-bold flex items-center gap-2"><Crown className="h-5 w-5 text-primary" /> Monthly plan</h2>
              <p className="mt-1 text-3xl font-black">KSh {MONTHLY_PLAN_PRICE.toLocaleString()}<span className="text-sm font-medium text-muted-foreground"> / month</span></p>
              <p className="mt-1 text-sm text-muted-foreground">{MONTHLY_PLAN_LISTINGS} new listings every month. Your listings stay live while you keep paying. Also lets you manage your company page. For a 16th listing in the same month, choose a package.</p>
            </div>
            <div className="rounded-xl bg-primary-soft px-4 py-3 text-center">
              <p className="text-xs text-muted-foreground">Per listing</p>
              <p className="text-2xl font-black text-primary">KSh {MONTHLY_PER_LISTING}</p>
              <p className="text-xs text-muted-foreground">a month</p>
            </div>
          </div>
          {range && (
            <p className="mt-3 text-sm">
              With packages, one listing for a month costs KSh {range.min.toLocaleString()} to KSh {range.max.toLocaleString()}.
              {" "}{MONTHLY_PLAN_LISTINGS} listings with the cheapest package would cost about KSh {(range.min * MONTHLY_PLAN_LISTINGS).toLocaleString()} a month.
            </p>
          )}
          <button type="button" onClick={() => setPlanPay(true)} className="mt-4 btn-primary btn-primary-hover"><Crown className="h-4 w-4" /> Get the monthly plan</button>
          <p className="mt-2 text-xs text-muted-foreground">After we confirm your payment, come back here and press “Use it for this property”.</p>
        </div>
      )}

      <MpesaModal
        open={planPay}
        onClose={() => setPlanPay(false)}
        title="Monthly plan, 1 month"
        amountKes={MONTHLY_PLAN_PRICE}
        initiate={async (phone) => tierFn({ data: { tier: MONTHLY_PLAN_SLUG, phone } })}
        onSuccess={() => { setPlanPay(false); qc.invalidateQueries({ queryKey: ["listing-allowance"] }); }}
      />

      {slots.length > 0 || pkgs?.length ? <h2 className="mt-10 text-lg font-bold">Or pay for this listing with a package</h2> : null}

      {slots.map((s) => (
        <div key={s.txnId} className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary-soft p-5">
          <div>
            <p className="font-bold">You have {s.left} {s.left === 1 ? "listing" : "listings"} left in your {s.name} package</p>
            <p className="text-sm text-muted-foreground">Already paid for. It runs until {new Date(s.until).toLocaleDateString("en-KE", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Nairobi" })}.</p>
          </div>
          <button type="button" disabled={covering} onClick={() => cover(s.txnId)} className="btn-primary btn-primary-hover disabled:opacity-60">{covering && <Loader2 className="h-4 w-4 animate-spin" />} Use it for this property</button>
        </div>
      ))}

      {isLoading && <div className="mt-8 text-sm text-muted-foreground">Loading packages…</div>}

      <div className="mt-8 grid gap-5 md:grid-cols-2 xl:grid-cols-4">
        {pkgs?.map((p: any) => {
          const chosen = selected === p.id;
          return (
            <button
              key={p.id}
              onClick={() => { setSelected(p.id); setPending(null); }}
              className={`text-left rounded-2xl border-2 p-5 bg-card transition-all ${chosen ? "border-primary shadow-lg scale-[1.01]" : "border-border hover:border-primary/40"}`}
            >
              <div className="flex items-center justify-between">
                <div className="text-lg font-bold">{p.name}</div>
                {p.is_featured && <span className="text-[10px] uppercase font-bold text-secondary bg-secondary/10 px-2 py-0.5 rounded-full">Featured</span>}
              </div>
              <div className="mt-2 text-3xl font-black">
                {Number(p.price) === 0 ? "Free" : `KSh ${Number(p.price).toLocaleString()}`}
              </div>
              <div className="text-xs text-muted-foreground">{p.duration_days} days · about KSh {perListingMonth(p).toLocaleString()} per listing a month</div>
              {p.description && <p className="text-xs text-muted-foreground mt-3">{p.description}</p>}
              <div className="mt-4 space-y-1.5">
                <Row ok={true} label={`${p.max_listings} listing${p.max_listings > 1 ? "s" : ""}`} />
                <Row ok={true} label={`Up to ${p.max_photos} photos`} />
                <Row ok={p.max_videos > 0} label={`${p.max_videos} video${p.max_videos !== 1 ? "s" : ""}`} />
                <Row ok={p.is_featured} label="Featured listing" />
                <Row ok={p.homepage_placement} label="Homepage placement" />
                <Row ok={p.priority_search} label="Priority search" />
                <Row ok={p.category_highlight} label="Category highlight" />
                <Row ok={p.analytics_enabled} label="Analytics" />
                <Row ok={p.whatsapp_button} label="WhatsApp button" />
                <Row ok={p.lead_management} label="Lead management" />
              </div>
            </button>
          );
        })}
      </div>

      {activePkg && (
        <div className="mt-8 rounded-2xl border border-border bg-card p-6 max-w-2xl">
          <div className="text-sm font-semibold flex items-center gap-2"><Star className="h-4 w-4 text-primary" /> {activePkg.name} · KSh {Number(activePkg.price).toLocaleString()}</div>
          {isTillPayment(pending) ? (
            <div className="mt-4"><TillPayment key={pending} checkoutRequestId={pending!} amount={Number(activePkg.price)} /></div>
          ) : (<>
          {Number(activePkg.price) > 0 && (
            <>
              <label className="mt-4 block text-xs font-semibold">{tillMode ? "The M-Pesa number you will pay with" : "M-Pesa phone"}</label>
              <div className="mt-1 flex gap-2">
                <div className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm text-muted-foreground"><Phone className="h-4 w-4" /> +254</div>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0712 345 678"
                  className="flex-1 rounded-lg border border-border bg-field px-3 py-2 text-sm"
                />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{tillMode ? "Next we show you the till number to pay." : `M-Pesa will ask this phone to approve KSh ${Number(activePkg.price).toLocaleString()}.`}</p>
            </>
          )}
          <button
            onClick={pay}
            disabled={polling}
            className="mt-4 btn-primary btn-primary-hover inline-flex items-center gap-2"
          >
            {polling ? <><Loader2 className="h-4 w-4 animate-spin" /> Waiting for payment…</> : <><ShieldCheck className="h-4 w-4" /> {Number(activePkg.price) === 0 ? "Submit for review" : tillMode ? "Continue to payment" : "Pay & submit for review"}</>}
          </button>
          {pending && <div className="mt-2 text-xs text-muted-foreground">Ref: {pending}</div>}
          </>)}
        </div>
      )}
    </div>
  );
}
