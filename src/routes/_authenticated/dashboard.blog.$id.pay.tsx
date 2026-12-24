import { createFileRoute, Link, useNavigate, useParams } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { listBlogPackages, startBlogSubmissionPayment, getMyBlogPost, resubmitBlogPost, listBlogPostPurchases } from "@/lib/blog-submission.functions";
import { supabase } from "@/integrations/supabase/client";
import { getPaymentStatus } from "@/lib/payments.functions";
import { isTillPayment } from "@/lib/till";
import { TillPayment, useTillMode } from "@/components/site/TillPayment";
import { toast } from "sonner";
import { Check, Loader2, Star, Phone, ShieldCheck, Sparkles } from "lucide-react";
import { SupportBanner } from "@/components/site/SupportBanner";

export const Route = createFileRoute("/_authenticated/dashboard/blog/$id/pay")({
  component: PayForBlog,
  head: () => ({ meta: [{ title: "Choose a package — Foxwood Blog" }, { name: "robots", content: "noindex" }] }),
});

function Row({ ok, label }: { ok: boolean; label: string }) {
  return (
    <div className={`flex items-center gap-2 text-sm ${ok ? "text-foreground" : "text-muted-foreground/50 line-through"}`}>
      <Check className={`h-4 w-4 ${ok ? "text-primary" : "text-muted-foreground/40"}`} /> {label}
    </div>
  );
}

function PayForBlog() {
  const { id } = useParams({ from: "/_authenticated/dashboard/blog/$id/pay" });
  const nav = useNavigate();
  const start = useServerFn(startBlogSubmissionPayment);
  const check = useServerFn(getPaymentStatus);
  const load = useServerFn(getMyBlogPost);
  const packagesFn = useServerFn(listBlogPackages);

  const [selected, setSelected] = useState<string | null>(null);
  const [phone, setPhone] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [polling, setPolling] = useState(false);
  const tillMode = useTillMode();

  const { data: post } = useQuery({ queryKey: ["my-blog-post", id], queryFn: () => load({ data: { id } }) });
  const { data: pkgs, isLoading } = useQuery({ queryKey: ["blog-packages"], queryFn: () => packagesFn() });

  const qc = useQueryClient();
  const purchasesFn = useServerFn(listBlogPostPurchases);
  const resubmit = useServerFn(resubmitBlogPost);
  const [sending, setSending] = useState(false);
  const { data: purchases } = useQuery({ queryKey: ["blog-purchases", id], queryFn: () => purchasesFn({ data: { postId: id } }) });
  const { data: waiting, isLoading: waitingLoading } = useQuery({
    queryKey: ["blog-waiting-payment", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("mpesa_transactions").select("checkout_request_id, amount, claimed_code")
        .eq("blog_post_id", id).eq("status", "pending").not("claimed_code", "is", null)
        .order("created_at", { ascending: false }).limit(1);
      if (error) throw error;
      return data[0] ?? null;
    },
  });
  const paid = post?.status !== "expired" && !!purchases?.some((p: any) => p.status === "active");
  const sent = !!post && ["paid", "pending_review", "approved", "published", "archived"].includes(post.status);
  const ready = !!post && !!purchases && !waitingLoading;

  async function sendAgain() {
    setSending(true);
    try {
      await resubmit({ data: { postId: id } });
      qc.invalidateQueries({ queryKey: ["my-blog-posts"] });
      qc.invalidateQueries({ queryKey: ["my-blog-post", id] });
      toast.success("Sent to Foxwood for review");
      nav({ to: "/dashboard/blog" });
    } catch (e: any) { toast.error(e?.message ?? "That did not work. Please try again."); }
    finally { setSending(false); }
  }

  const activePkg = pkgs?.find((p: any) => p.id === selected);

  async function pay() {
    if (!activePkg) return toast.error("Pick a package");
    if (!phone && Number(activePkg.price) > 0) return toast.error("Enter your M-Pesa phone number");
    try {
      const res: any = await start({ data: { postId: id, packageId: activePkg.id, phone: phone || "0700000000" } });
      if (res.free) {
        toast.success("Sent to Foxwood for review");
        qc.invalidateQueries({ queryKey: ["my-blog-posts"] });
        nav({ to: "/dashboard/blog" });
        return;
      }
      if (isTillPayment(res.checkoutRequestId)) { setPending(res.checkoutRequestId); return; }
      toast.success(res.customerMessage ?? "Check your phone to approve the payment");
      setPending(res.checkoutRequestId); setPolling(true);
      const iv = setInterval(async () => {
        const st: any = await check({ data: { checkoutRequestId: res.checkoutRequestId } });
        if (!st) return;
        if (st.status === "success") {
          clearInterval(iv); setPolling(false);
          toast.success("Payment received — your post is now awaiting admin review");
          nav({ to: "/dashboard/blog" });
        } else if (st.status === "failed" || st.status === "cancelled") {
          clearInterval(iv); setPolling(false);
          toast.error(st.result_desc ?? "Payment failed");
        }
      }, 4000);
      setTimeout(() => { clearInterval(iv); setPolling(false); }, 120_000);
    } catch (e: any) { toast.error(e.message ?? "Payment failed"); }
  }

  if (!ready) return <div className="text-sm text-muted-foreground">Loading…</div>;
  if (sent || waiting || paid) {
    return (
      <div className="max-w-2xl rounded-2xl border border-border bg-card p-6">
        <h1 className="text-2xl font-bold">{sent ? (post.status === "published" ? "This post is live" : "Your post is with Foxwood") : waiting ? "We are checking your payment" : "Your post is already paid for"}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          <span className="font-medium text-foreground">{post.title}</span>.{" "}
          {sent ? "There is nothing more to pay or send."
            : waiting ? `We have your M-Pesa code ${waiting.claimed_code}. When the payment is confirmed, your post goes for review and we email you.`
            : "Send it to Foxwood for review. You do not pay again."}
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          {!sent && !waiting && (
            <button type="button" onClick={sendAgain} disabled={sending} className="btn-primary btn-primary-hover inline-flex items-center gap-2 text-sm">
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />} Send for review
            </button>
          )}
          <Link to="/dashboard/blog" className="btn-ghost text-sm">Back to my blogs</Link>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="mb-4">
        <SupportBanner context="payment" whatsappMessage="Hello Foxwood Properties, I need help completing a blog package payment." />
      </div>
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-primary bg-primary-soft rounded-full px-3 py-1">
            <Sparkles className="h-3.5 w-3.5" /> Submit your blog post
          </div>
          <h1 className="text-2xl font-bold mt-2">Choose a blog package</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {post?.title && <>For <span className="font-medium text-foreground">{post.title}</span>. </>}
            After payment, Foxwood reviews your article. Your days start when it goes live.
          </p>
        </div>
        <Link to="/dashboard/blog" className="btn-ghost text-sm self-start">Back to my blogs</Link>
      </div>

      {isLoading && <div className="mt-8 text-sm text-muted-foreground">Loading packages…</div>}

      <div className="mt-8 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {pkgs?.map((p: any) => {
          const chosen = selected === p.id;
          const features: string[] = Array.isArray(p.features) ? p.features : [];
          return (
            <button key={p.id} onClick={() => { setSelected(p.id); setPending(null); }}
              className={`text-left rounded-2xl border-2 p-5 bg-card transition-all ${chosen ? "border-primary shadow-lg scale-[1.01]" : "border-border hover:border-primary/40"}`}>
              <div className="flex items-center justify-between">
                <div className="text-lg font-bold">{p.name}</div>
                {p.is_sponsored && <span className="text-[10px] uppercase font-bold text-secondary bg-secondary/10 px-2 py-0.5 rounded-full">Sponsored</span>}
                {p.is_featured && !p.is_sponsored && <span className="text-[10px] uppercase font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-full">Featured</span>}
              </div>
              <div className="mt-2 text-3xl font-black">
                {Number(p.price) === 0 ? "Free" : `KSh ${Number(p.price).toLocaleString()}`}
              </div>
              <div className="text-xs text-muted-foreground">{p.duration_days} days publication</div>
              {p.description && <p className="text-xs text-muted-foreground mt-3">{p.description}</p>}
              <div className="mt-4 space-y-1.5">
                <Row ok={true} label={`${p.duration_days}-day publication`} />
                <Row ok={p.is_featured} label="Featured on blog homepage" />
                <Row ok={p.homepage_placement} label="Site homepage exposure" />
                <Row ok={p.priority_placement} label="Priority in listings" />
                <Row ok={p.is_sponsored} label={`Sponsored badge`} />
                {features.map((f, i) => <Row key={i} ok={true} label={f} />)}
              </div>
            </button>
          );
        })}
      </div>

      {activePkg && (
        <div className="mt-8 rounded-2xl border border-border bg-card p-6 max-w-2xl">
          <div className="text-sm font-semibold flex items-center gap-2">
            <Star className="h-4 w-4 text-primary" /> {activePkg.name} · {Number(activePkg.price) === 0 ? "Free" : `KSh ${Number(activePkg.price).toLocaleString()}`}
          </div>
          {isTillPayment(pending) ? (
            <div className="mt-4"><TillPayment key={pending} checkoutRequestId={pending!} amount={Number(activePkg.price)} onSent={() => qc.invalidateQueries({ queryKey: ["blog-waiting-payment", id] })} /></div>
          ) : (<>
          {Number(activePkg.price) > 0 && (
            <>
              <label className="mt-4 block text-xs font-semibold">{tillMode ? "The M-Pesa number you will pay with" : "M-Pesa phone"}</label>
              <div className="mt-1 flex gap-2">
                <div className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm text-muted-foreground">
                  <Phone className="h-4 w-4" /> +254
                </div>
                <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0712 345 678"
                  className="flex-1 rounded-lg border border-border bg-field px-3 py-2 text-sm" />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{tillMode ? "Next we show you the till number to pay." : `M-Pesa will ask this phone to approve KSh ${Number(activePkg.price).toLocaleString()}.`}</p>
            </>
          )}
          <button onClick={pay} disabled={polling}
            className="mt-4 btn-primary btn-primary-hover inline-flex items-center gap-2">
            {polling ? <><Loader2 className="h-4 w-4 animate-spin" /> Waiting for payment…</>
              : <><ShieldCheck className="h-4 w-4" /> {Number(activePkg.price) === 0 ? "Submit for review" : tillMode ? "Continue to payment" : "Pay & submit for review"}</>}
          </button>
          {pending && <div className="mt-2 text-xs text-muted-foreground">Ref: {pending}</div>}
          </>)}
        </div>
      )}
    </>
  );
}
