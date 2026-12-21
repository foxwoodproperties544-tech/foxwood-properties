import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Building2, CheckCircle2, ExternalLink, ImagePlus, Loader2, Lock, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useRoles } from "@/hooks/use-role";
import { companyBySlug } from "@/lib/business-directory";
import { companyMedia } from "@/lib/company-media";
import { COMPANY_PAGE_PRICE, MAX_COMPANY_PHOTOS, companyPagesQuery, removeCompanyImage, uploadCompanyImage } from "@/lib/company-pages";
import { startCompanyPayment } from "@/lib/company-billing.functions";
import { isTillPayment } from "@/lib/till";
import { CompanyReport } from "@/components/dashboard/CompanyReport";
import { CompanyPositions } from "@/components/dashboard/CompanyPositions";
import { TillPayment, useTillMode } from "@/components/site/TillPayment";
import { getPaymentStatus } from "@/lib/payments.functions";
import { SUPPORT_PHONE_DISPLAY } from "@/lib/support";

export const Route = createFileRoute("/_authenticated/dashboard/company-page")({
  validateSearch: (s: Record<string, unknown>): { company?: string } => ({
    company: typeof s.company === "string" && companyBySlug(s.company) ? s.company : undefined,
  }),
  component: CompanyPageManager,
  head: () => ({ meta: [{ title: "My company page — Foxwood Properties" }, { name: "robots", content: "noindex" }] }),
});

const price = `KSh ${COMPANY_PAGE_PRICE.toLocaleString()}`;
const day = (d: string) => new Date(d).toLocaleDateString("en-KE", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Nairobi" });

function CompanyPageManager() {
  const { user } = useAuth();
  const { isAdmin, loading } = useRoles();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: mine = [], isLoading } = useQuery({
    queryKey: ["my-company-pages", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("my_company_pages");
      if (error) throw error;
      return data ?? [];
    },
  });

  if (loading || isLoading) return <div className="container-page py-24 text-center text-sm text-muted-foreground">Loading…</div>;

  const own = mine.find((m) => m.slug === search.company) ?? (isAdmin && search.company ? undefined : mine[0]);
  const slug = own?.slug ?? (isAdmin ? search.company : undefined);
  const company = slug ? companyBySlug(slug) : undefined;

  if (!slug || !company) {
    return (
      <div className="container-page max-w-lg py-12 text-center">
        <Building2 className="mx-auto h-10 w-10 text-primary" />
        <h1 className="mt-3 text-2xl font-bold">You do not manage a company page yet</h1>
        <p className="mt-2 text-sm text-muted-foreground">Claim your business first. After we approve it and you pay the monthly plan ({price} a month), you can change the page here and add 15 new listings every month. You can also pay to be a Featured company or to hold position 1, 2 or 3 in the directory.</p>
        <Link to={isAdmin ? "/admin/companies" : "/dashboard/claim-company"} search={isAdmin ? undefined : { company: search.company }} className="btn-primary btn-primary-hover mt-5 inline-flex">{isAdmin ? "Choose a company" : "Claim my business"}</Link>
      </div>
    );
  }

  const active = isAdmin || !!own?.active;
  return (
    <div className="container-page max-w-3xl py-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">{company.name}</h1>
          <Link to="/directory/$slug" params={{ slug }} className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">See the page visitors see <ExternalLink className="h-3.5 w-3.5" /></Link>
        </div>
        {mine.length > 1 && (
          <select aria-label="Choose a company" value={slug} onChange={(e) => navigate({ search: { company: e.target.value } })} className="rounded-lg border border-border bg-field px-3 py-2 text-sm">
            {mine.map((m) => <option key={m.slug} value={m.slug}>{m.company}</option>)}
          </select>
        )}
      </div>

      {own && <BillingCard slug={slug} company={company.name} paidUntil={own.paid_until} active={own.active} />}
      {own && <CompanyReport slug={slug} />}
      {own && <CompanyPositions slug={slug} />}
      {!own && isAdmin && <p className="mt-6 rounded-2xl bg-primary-soft p-4 text-sm">You are changing this page as Foxwood staff.</p>}
      {active ? <Editor key={slug} slug={slug} company={company.name} /> : (
        <div className="mt-6 rounded-2xl border border-dashed border-border p-8 text-center">
          <Lock className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="mt-2 font-semibold">Pay for this month to change your page</p>
          <p className="mt-1 text-sm text-muted-foreground">Your page stays on Foxwood. You can change the logo, photos, contacts and description as soon as the payment is confirmed.</p>
        </div>
      )}
    </div>
  );
}

function BillingCard({ slug, company, paidUntil, active }: { slug: string; company: string; paidUntil: string | null; active: boolean }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const tillMode = useTillMode();
  const payFn = useServerFn(startCompanyPayment);
  const statusFn = useServerFn(getPaymentStatus);
  const [phone, setPhone] = useState("");
  const [waiting, setWaiting] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const { data: payments = [] } = useQuery({
    queryKey: ["company-payments", slug, user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("company_payments").select("id, amount, reference, paid_until, created_at").eq("slug", slug).order("created_at", { ascending: false }).limit(12);
      if (error) throw error;
      return data ?? [];
    },
  });

  useEffect(() => {
    if (!waiting || isTillPayment(waiting)) return;
    const started = Date.now();
    const t = setInterval(async () => {
      const r: any = await statusFn({ data: { checkoutRequestId: waiting } }).catch(() => null);
      if (r?.status === "success") {
        toast.success("Payment received. You can now change your page.");
        qc.invalidateQueries({ queryKey: ["my-company-pages"] });
        qc.invalidateQueries({ queryKey: ["company-payments"] });
        setWaiting(null);
      } else if (r && r.status !== "pending") {
        toast.error(r.status === "cancelled" ? "You cancelled the payment." : r.result_desc ?? "The payment did not go through.");
        setWaiting(null);
      } else if (Date.now() - started > 150_000) {
        toast("We have not heard from M-Pesa yet. If you paid, your page will unlock by itself.");
        setWaiting(null);
      }
    }, 3000);
    return () => clearInterval(t);
  }, [waiting, statusFn, qc]);

  async function pay(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await payFn({ data: { slug, phone: phone.trim() } });
      setWaiting(r.checkoutRequestId);
    } catch (err: any) { toast.error(err?.message ?? "The payment could not start."); }
    finally { setBusy(false); }
  }

  return (
    <section aria-labelledby="billing" className={`mt-6 rounded-2xl border p-5 ${active ? "border-primary/30 bg-primary-soft" : "border-amber-300 bg-amber-50 text-slate-900"}`}>
      <h2 id="billing" className="flex items-center gap-2 font-bold">
        {active ? <CheckCircle2 className="h-5 w-5 text-primary" /> : <Lock className="h-5 w-5 text-amber-600" />}
        {active ? `Paid until ${day(paidUntil!)}` : paidUntil ? `Your month ended on ${day(paidUntil)}` : "One step left: pay for your first month"}
      </h2>
      <p className="mt-1 text-sm opacity-80">{price} for one month of the monthly plan: your company page plus 15 new listings every month. It does not renew by itself: we remind you, and you choose to pay again.{active && " Paying early adds a month to your date."}</p>

      {isTillPayment(waiting) ? <div className="mt-4"><TillPayment key={waiting} checkoutRequestId={waiting!} amount={COMPANY_PAGE_PRICE} /></div>
        : waiting ? <p className="mt-4 flex items-center gap-2 text-sm font-semibold"><Loader2 className="h-4 w-4 animate-spin" /> Check your phone and enter your M-Pesa PIN…</p> : (
          <form onSubmit={pay} className="mt-4 flex flex-wrap gap-2">
            <input required type="tel" aria-label="M-Pesa phone number" aria-describedby="pay-help" placeholder={tillMode ? "M-Pesa number you will pay with" : "M-Pesa number, 07…"} value={phone} onChange={(e) => setPhone(e.target.value)} className="min-w-0 flex-1 basis-56 rounded-full border border-border bg-background px-4 py-2.5 text-sm text-foreground" />
            <button disabled={busy} className="btn-primary btn-primary-hover">{busy ? "Starting…" : `${active ? "Renew" : "Pay"} ${price}`}</button>
            <p id="pay-help" className="w-full text-xs opacity-80">Need help? Call {SUPPORT_PHONE_DISPLAY}.</p>
          </form>
        )}

      {payments.length > 0 && (
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer font-semibold">Your payments</summary>
          <ul className="mt-2 space-y-1">{payments.map((p) => <li key={p.id}>{day(p.created_at)}: KSh {Number(p.amount).toLocaleString()}, receipt {p.reference}, until {day(p.paid_until)}</li>)}</ul>
        </details>
      )}
    </section>
  );
}

const TEXT_FIELDS = ["about", "services", "phone", "email", "website", "address"] as const;
type TextKey = (typeof TEXT_FIELDS)[number];

function Editor({ slug, company }: { slug: string; company: string }) {
  const qc = useQueryClient();
  const base = companyBySlug(slug)!;
  const { data: rows, isLoading } = useQuery({ ...companyPagesQuery, staleTime: 0 });
  const row = rows?.find((r) => r.slug === slug);
  const [text, setText] = useState<Record<TextKey, string> | null>(null);
  const [busy, setBusy] = useState<"" | "save" | "logo" | "photo">("");

  useEffect(() => {
    if (rows && !text) setText(Object.fromEntries(TEXT_FIELDS.map((k) => [k, row?.[k] ?? ""])) as Record<TextKey, string>);
  }, [rows, row, text]);

  if (isLoading || !text) return <p className="mt-8 text-sm text-muted-foreground">Loading your page…</p>;

  const media = companyMedia(company);
  const photos = row?.photos ?? [];
  const logo = row?.logo_url ?? media.logo;

  /** Saves and fails loudly: a refused change returns no row instead of an error. */
  async function write(patch: Record<string, unknown>) {
    const res = row
      ? await supabase.from("company_pages").update(patch as any).eq("slug", slug).select("slug")
      : await supabase.from("company_pages").insert({ slug, company, ...patch } as any).select("slug");
    if (res.error) throw new Error(res.error.message.includes("check constraint") ? "Please check the email, website and phone number." : res.error.message);
    if (!res.data?.length) throw new Error("Your month has ended. Please renew to change your page.");
    await qc.invalidateQueries({ queryKey: ["company-pages"] });
  }

  async function saveText(e: React.FormEvent) {
    e.preventDefault();
    setBusy("save");
    try {
      const t = Object.fromEntries(TEXT_FIELDS.map((k) => [k, text![k].trim() || null])) as Record<TextKey, string | null>;
      if (t.website && !/^https?:\/\//.test(t.website)) t.website = `https://${t.website}`;
      await write(t);
      setText((x) => ({ ...x!, website: t.website ?? "" }));
      toast.success("Saved. Your page is updated.");
    } catch (err: any) { toast.error(err.message); } finally { setBusy(""); }
  }

  async function addImage(kind: "logo" | "photo", files: FileList | null) {
    const list = Array.from(files ?? []).slice(0, kind === "logo" ? 1 : MAX_COMPANY_PHOTOS - photos.length);
    if (!list.length) return;
    setBusy(kind);
    const added: string[] = [];
    try {
      if (!row) await write({}); // The company's folder opens once its page exists.
      for (const f of list) added.push(await uploadCompanyImage(slug, f, kind));
      await saveImages(kind === "logo" ? { logo_url: added[0] } : { photos: [...photos, ...added] });
      if (kind === "logo" && row?.logo_url) removeCompanyImage(row.logo_url);
      toast.success(kind === "logo" ? "Logo updated." : "Photos added.");
    } catch (err: any) { added.forEach(removeCompanyImage); toast.error(err.message ?? "That picture could not be added."); }
    finally { setBusy(""); }
  }

  async function saveImages(patch: { logo_url?: string | null; photos?: string[] }) {
    const { data, error } = await supabase.from("company_pages").update(patch).eq("slug", slug).select("slug");
    if (error) throw error;
    if (!data?.length) throw new Error("Your month has ended. Please renew to change your page.");
    await qc.invalidateQueries({ queryKey: ["company-pages"] });
  }

  async function changePhotos(next: string[], removed?: string) {
    setBusy("photo");
    try { await saveImages({ photos: next }); if (removed) removeCompanyImage(removed); } catch (err: any) { toast.error(err.message); } finally { setBusy(""); }
  }

  const input = "mt-1 w-full rounded-lg border border-border bg-field px-4 py-2.5 text-sm outline-none focus:border-primary";
  const label = "text-xs font-semibold text-foreground/80";
  const field = (k: TextKey, name: string, max: number, hint?: string, type = "text") => (
    <div>
      <label htmlFor={`f-${k}`} className={label}>{name}</label>
      <input id={`f-${k}`} type={type} maxLength={max} value={text[k]} placeholder={hint} onChange={(e) => setText({ ...text, [k]: e.target.value })} className={input} />
    </div>
  );

  return (
    <div className="mt-6 space-y-6">
      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="font-bold">Logo</h2>
        <div className="mt-3 flex items-center gap-4">
          {logo ? <img src={logo} alt={`${company} logo`} className="h-20 w-20 rounded-2xl border border-border bg-white object-contain p-1" /> : <span className="grid h-20 w-20 place-items-center rounded-2xl border border-dashed border-border text-xs text-muted-foreground">No logo</span>}
          <label className="btn-ghost cursor-pointer text-sm">
            <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={!!busy} onChange={(e) => { addImage("logo", e.target.files); e.target.value = ""; }} />
            {busy === "logo" ? <><Loader2 className="h-4 w-4 animate-spin" /> Adding…</> : logo ? "Change logo" : "Add logo"}
          </label>
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="font-bold">Photos <span className="text-sm font-normal text-muted-foreground">({photos.length} of {MAX_COMPANY_PHOTOS})</span></h2>
        <p className="mt-1 text-xs text-muted-foreground">Use your own photos. The first one is the large photo at the top.{!photos.length && media.photos.length > 0 && " Until you add some, your page shows the photos from your website."}</p>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {photos.map((src, i) => (
            <div key={src} className="relative aspect-[4/3] overflow-hidden rounded-xl border border-border">
              <img src={src} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
              <button type="button" disabled={!!busy} aria-label={`Remove photo ${i + 1}`} onClick={() => changePhotos(photos.filter((p) => p !== src), src)} className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-background/95 shadow"><X className="h-4 w-4" /></button>
              {i === 0 ? <span className="absolute bottom-2 left-2 rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold text-primary-foreground">Main photo</span>
                : <button type="button" disabled={!!busy} onClick={() => changePhotos([src, ...photos.filter((p) => p !== src)])} className="absolute bottom-2 left-2 rounded-full bg-background/95 px-2 py-1 text-[11px] font-semibold shadow">Make main</button>}
            </div>
          ))}
          {photos.length < MAX_COMPANY_PHOTOS && (
            <label className="grid aspect-[4/3] cursor-pointer place-items-center rounded-xl border-2 border-dashed border-border text-center text-sm font-semibold hover:border-primary hover:text-primary">
              <input type="file" multiple accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={!!busy} onChange={(e) => { addImage("photo", e.target.files); e.target.value = ""; }} />
              <span>{busy === "photo" ? <Loader2 className="mx-auto h-6 w-6 animate-spin" /> : <ImagePlus className="mx-auto h-6 w-6" />}Add photos</span>
            </label>
          )}
        </div>
      </section>

      <form onSubmit={saveText} className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <h2 className="font-bold">Details</h2>
        <p className="!mt-1 text-xs text-muted-foreground">Leave a box empty to keep what the page shows now.</p>
        <div>
          <label htmlFor="f-about" className={label}>About the company</label>
          <textarea id="f-about" rows={5} maxLength={2000} value={text.about} onChange={(e) => setText({ ...text, about: e.target.value })} className={input} />
        </div>
        {field("services", "Services, in one line", 200, base.services)}
        <div className="grid gap-4 sm:grid-cols-2">
          {field("phone", "Phone", 30, base.phone, "tel")}
          {field("email", "Email", 255, base.email, "email")}
          {field("website", "Website", 300, base.website ?? "www.company.co.ke")}
          {field("address", "Address", 200, base.address)}
        </div>
        <button disabled={!!busy} className="btn-primary btn-primary-hover">{busy === "save" ? "Saving…" : "Save details"}</button>
      </form>
    </div>
  );
}
