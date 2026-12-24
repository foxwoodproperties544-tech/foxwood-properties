// Server-only. The single place where a payment is confirmed and its purchase applied.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { queryStkStatus } from "./mpesa.server";
import { isTillPayment, paymentFor } from "./till";
import { positionFromMarker } from "./company-positions";

export type SettleStatus = "pending" | "success" | "failed" | "cancelled" | "unknown";

/** Receipt number from a stored callback. For display only, never proof of payment. */
export function receiptFrom(payload: unknown): string | null {
  const items = (payload as any)?.Body?.stkCallback?.CallbackMetadata?.Item;
  if (!Array.isArray(items)) return null;
  const v = items.find((i: any) => i?.Name === "MpesaReceiptNumber")?.Value;
  return v === undefined || v === null || v === "" ? null : String(v);
}

/**
 * Ask Safaricom about a pending payment and, only if Safaricom confirms it, apply the purchase.
 * Safe to call repeatedly: one caller wins the pending -> final update, the rest do nothing.
 */
export async function settlePayment(checkoutRequestId: string): Promise<SettleStatus> {
  const { data: txn } = await supabaseAdmin
    .from("mpesa_transactions").select("*").eq("checkout_request_id", checkoutRequestId).maybeSingle();
  if (!txn) return "unknown";
  if (txn.status !== "pending") return txn.status as SettleStatus;

  // Paid by hand to the till: only staff can confirm it, see settleTillPayment().
  if (isTillPayment(checkoutRequestId)) return "pending";

  const result = await queryStkStatus(checkoutRequestId);
  if (!result.final) return "pending";

  const success = result.resultCode === 0;
  const status = success ? "success" : result.resultCode === 1032 ? "cancelled" : "failed";
  const receipt = success ? receiptFrom(txn.raw_callback) : null;
  const finish = (mpesa_receipt: string | null) =>
    supabaseAdmin.from("mpesa_transactions").update({
      status, result_code: result.resultCode, result_desc: result.resultDesc, mpesa_receipt,
    }).eq("id", txn.id).eq("status", "pending").select("id").maybeSingle();

  let { data: updated, error } = await finish(receipt);
  // Safaricom confirmed this payment, so a clashing receipt must not block it.
  if (error?.code === "23505") ({ data: updated, error } = await finish(null));
  if (error) return "pending";
  if (!updated) return status;
  if (success) await applyPurchase(txn, receipt);
  return status;
}

/**
 * Staff decision on a payment made by hand to the till. Callers must have checked that this is an administrator.
 * `code` is the code the administrator looked at, so a code changed meanwhile is never confirmed by mistake.
 */
export async function settleTillPayment(i: { id: string; code: string; approve: boolean; note?: string; adminId: string }) {
  const { data: txn } = await supabaseAdmin.from("mpesa_transactions").select("*").eq("id", i.id).maybeSingle();
  if (!txn || !isTillPayment(txn.checkout_request_id)) throw new Error("Payment not found.");
  if (i.approve) {
    const { data: used } = await supabaseAdmin.from("company_payments").select("id").eq("reference", i.code).maybeSingle();
    if (used) throw new Error("That M-Pesa code has already been used.");
  }
  const reason = i.note || "We could not find this payment in our till. Please check the code and try again, or contact us.";
  const { data: updated, error } = await supabaseAdmin.from("mpesa_transactions").update({
    status: i.approve ? "success" : "failed", decided_by: i.adminId,
    mpesa_receipt: i.approve ? i.code : null, result_desc: i.approve ? "Confirmed by Foxwood" : reason,
  }).eq("id", txn.id).eq("status", "pending").eq("claimed_code", i.code).select("id").maybeSingle();
  if (error?.code === "23505") throw new Error("That M-Pesa code has already been used.");
  if (error) throw new Error(error.message);
  if (!updated) throw new Error("This payment changed while you were looking at it. Please check it again.");

  if (i.approve) await applyPurchase(txn, i.code);
  else await supabaseAdmin.from("notifications").insert({
    user_id: txn.user_id, type: "payment_failed", title: "We could not confirm your payment", body: reason, link: "/dashboard/payment-history",
  });
  // Company payments send their own email with the dates.
  if (i.approve && (txn.tier === "company_page" || positionFromMarker(txn.tier))) return;
  const { error: mailError } = await supabaseAdmin.rpc("email_party", {
    _kind: "payment_update", _to: txn.user_id, _ref: txn.id, _link: "/dashboard/payment-history",
    _payload: {
      heading: i.approve ? "Payment received, thank you" : "We could not confirm your payment",
      item: paymentFor(txn), paid: `KSh ${Number(txn.amount).toLocaleString("en-KE")}`, receipt: i.code,
      message: i.approve
        ? txn.purpose === "listing_package" ? "Your listing is now with Foxwood for approval."
          : txn.purpose === "blog_submission" && !(txn.metadata as { renewal?: boolean } | null)?.renewal ? "Your blog post is now with Foxwood for review. We will email you when it is live."
          : "Your payment is confirmed and your order is being processed."
        : reason,
    },
  });
  if (mailError) console.error("[payments] email not queued", mailError.message);
}

async function applyPurchase(
  txn: NonNullable<Awaited<ReturnType<typeof loadTxn>>>,
  receipt: string | null,
) {
    // Apply the purchase effect
    if (txn.purpose === "feature_listing" && txn.property_id && txn.duration_days) {
      // Renewing while still featured adds the month on top of the time left.
      const { data: cur } = await supabaseAdmin.from("properties").select("featured_until").eq("id", txn.property_id).maybeSingle();
      const left = cur?.featured_until ? new Date(cur.featured_until).getTime() : 0;
      const until = new Date(Math.max(Date.now(), left) + txn.duration_days * 86400_000).toISOString();
      await supabaseAdmin.from("properties").update({
        is_featured: true, featured_until: until, featured: true,
      }).eq("id", txn.property_id);
    } else if (txn.purpose === "upgrade_tier" && txn.tier === "monthly") {
      // The KSh 3,000 monthly plan: one more month for listings and any company page this person manages.
      const { error } = await supabaseAdmin.rpc("extend_monthly_plan", { _user: txn.user_id });
      if (error) console.error("[payments] monthly plan not applied", txn.id, error.message);
    } else if (txn.purpose === "upgrade_tier" && txn.tier) {
      const { data: plan } = await supabaseAdmin
        .from("tier_plans").select("*").eq("slug", txn.tier).maybeSingle();
      const days = plan?.duration_days ?? txn.duration_days ?? 30;
      const quota = plan?.listing_quota ?? 3;
      // Renewal of the *same* active plan extends from the current expiry;
      // a new/upgrade plan starts today.
      const { data: cur } = await supabaseAdmin
        .from("profiles").select("tier, tier_expires_at").eq("id", txn.user_id).maybeSingle();
      const base =
        cur?.tier === txn.tier && cur?.tier_expires_at && new Date(cur.tier_expires_at).getTime() > Date.now()
          ? new Date(cur.tier_expires_at).getTime()
          : Date.now();
      const expires = new Date(base + days * 86400_000).toISOString();
      await supabaseAdmin.from("profiles").update({
        tier: txn.tier,
        tier_expires_at: expires,
        listing_quota: quota,
        subscription_started_at: cur?.tier === txn.tier ? undefined : new Date().toISOString(),
        pending_tier: null,
        subscription_suspended: false,
        last_expiry_reminder_days: null,
      }).eq("id", txn.user_id);
      // Promote to agent role so they can access the Listings section.
      await supabaseAdmin.from("user_roles").upsert(
        { user_id: txn.user_id, role: "agent" as any },
        { onConflict: "user_id,role" }
      );

    } else if (txn.purpose === "verification_fee" && txn.property_id) {
      // Auto-create a pending verification request tied to the payment
      await supabaseAdmin.from("verification_requests").insert({
        property_id: txn.property_id,
        user_id: txn.user_id,
        notes: `Verification fee paid (${receipt ?? "unknown"})`,
      });
    } else if (txn.purpose === "other" && txn.tier === "agent_verification_sub") {
      // Monthly agent verification subscription (KSh 1,000 / 30 days).
      const days = txn.duration_days ?? 30;
      const { data: cur } = await supabaseAdmin
        .from("profiles")
        .select("verification_sub_expires_at, verification_sub_started_at")
        .eq("id", txn.user_id).maybeSingle();
      const curExp = (cur as any)?.verification_sub_expires_at;
      const base = curExp && new Date(curExp).getTime() > Date.now()
        ? new Date(curExp).getTime() : Date.now();
      await supabaseAdmin.from("profiles").update({
        verification_sub_started_at: (cur as any)?.verification_sub_started_at ?? new Date().toISOString(),
        verification_sub_expires_at: new Date(base + days * 86400_000).toISOString(),
        verified: true,
        agent_verification_status: "approved",
        agent_verification_reviewed_at: new Date().toISOString(),
        last_verif_reminder_days: null,

      } as any).eq("id", txn.user_id);
    } else if (txn.purpose === "other" && (txn.tier === "company_page" || positionFromMarker(txn.tier))) {
      // One month of managing a company page, or of a paid position. The database adds the month and tells the company.
      const slug = String((txn.metadata as any)?.slug ?? "");
      const position = positionFromMarker(txn.tier);
      const { error } = position
        ? await supabaseAdmin.rpc("apply_company_position", { _slug: slug, _kind: position, _user: txn.user_id, _amount: Number(txn.amount), _reference: receipt ?? txn.id })
        : await supabaseAdmin.rpc("apply_company_payment", { _slug: slug, _user: txn.user_id, _amount: Number(txn.amount), _method: "mpesa", _reference: receipt ?? txn.id });
      if (!error) return;
      // Paid but not applied, for example because the page changed hands meanwhile: staff must look at it.
      console.error("[payments] company payment not applied", txn.id, error.message);
      const { data: admins } = await supabaseAdmin.from("user_roles").select("user_id").eq("role", "admin");
      if (admins?.length) await supabaseAdmin.from("notifications").insert(admins.map((a) => ({
        user_id: a.user_id, type: "company_payment_problem", title: "A company payment needs your help",
        body: `KSh ${txn.amount} for ${slug} was paid (${receipt ?? "no receipt number"}) but could not be applied.`, link: "/admin/companies",
      })));
    } else if (txn.purpose === "listing_package" && txn.property_id && txn.package_id) {
      const { data: pkg } = await supabaseAdmin
        .from("listing_packages").select("*").eq("id", txn.package_id).maybeSingle();
      const days = pkg?.duration_days ?? txn.duration_days ?? 30;
      const meta = (txn as any).metadata ?? {};
      const renewalOf = meta?.renewal_of as string | undefined;
      if (renewalOf) {
        // Renew/upgrade existing purchase
        const { data: cur } = await supabaseAdmin
          .from("property_package_purchases").select("expires_at, mpesa_transaction_id").eq("id", renewalOf).maybeSingle();
        const base = meta.mode === "renew" && cur?.expires_at && new Date(cur.expires_at).getTime() > Date.now()
          ? new Date(cur.expires_at).getTime() : Date.now();
        const expires = new Date(base + days * 86400_000).toISOString();
        await supabaseAdmin.from("property_package_purchases").update({
          package_id: txn.package_id, status: "active",
          activated_at: new Date().toISOString(), expires_at: expires,
          pending_package_id: null, mpesa_transaction_id: txn.id,
        }).eq("id", renewalOf);
        // Other listings sharing the same package move to the new month together.
        if (cur?.mpesa_transaction_id) {
          await supabaseAdmin.from("property_package_purchases").update({
            package_id: txn.package_id, expires_at: expires, pending_package_id: null, mpesa_transaction_id: txn.id,
          }).eq("mpesa_transaction_id", cur.mpesa_transaction_id).eq("status", "active");
        }
        await supabaseAdmin.from("mpesa_transactions").update({ package_until: expires }).eq("id", txn.id);
        await supabaseAdmin.from("properties").update({
          status: "published",
          featured: pkg?.is_featured ?? false,
          is_featured: pkg?.is_featured ?? false,
          featured_until: pkg?.is_featured ? expires : null,
        }).eq("id", txn.property_id);
      } else {
        const expires = new Date(Date.now() + days * 86400_000).toISOString();
        await supabaseAdmin.from("property_package_purchases").update({
          status: "active", activated_at: new Date().toISOString(), expires_at: expires,
        }).eq("mpesa_transaction_id", txn.id);
        await supabaseAdmin.from("mpesa_transactions").update({ package_until: expires }).eq("id", txn.id);
        await supabaseAdmin.from("properties").update({
          status: "pending",
          listing_plan: null,
          featured: pkg?.is_featured ?? false,
          is_featured: pkg?.is_featured ?? false,
          featured_until: pkg?.is_featured ? expires : null,
        }).eq("id", txn.property_id);
      }
    } else if (txn.purpose === "advertisement" && (txn as any).ad_campaign_id) {
      const campaignId = (txn as any).ad_campaign_id as string;
      const meta = (txn as any).metadata ?? {};
      if (meta?.renewal) {
        const pkgId = meta.package_id as string | undefined;
        const { data: pkg } = pkgId
          ? await supabaseAdmin.from("ad_packages").select("*").eq("id", pkgId).maybeSingle()
          : { data: null as any };
        const days = pkg?.duration_days ?? txn.duration_days ?? 30;
        const { data: cur } = await supabaseAdmin
          .from("ad_campaigns").select("expires_at").eq("id", campaignId).maybeSingle();
        const base = meta.mode === "renew" && cur?.expires_at && new Date(cur.expires_at).getTime() > Date.now()
          ? new Date(cur.expires_at).getTime() : Date.now();
        const expires = new Date(base + days * 86400_000).toISOString();
        await supabaseAdmin.from("ad_campaigns").update({
          package_id: pkgId ?? undefined, placement: pkg?.placement ?? undefined,
          status: "active", starts_at: new Date().toISOString(),
          expires_at: expires, pending_package_id: null,
        }).eq("id", campaignId);
      } else {
        await supabaseAdmin.from("ad_campaigns").update({ status: "pending_review" }).eq("id", campaignId);
      }
    } else if (txn.purpose === "blog_submission" && (txn as any).blog_post_id && txn.package_id) {
      const postId = (txn as any).blog_post_id as string;
      const meta = (txn as any).metadata ?? {};
      const { data: pkg } = await supabaseAdmin
        .from("blog_packages").select("*").eq("id", txn.package_id).maybeSingle();
      const days = pkg?.duration_days ?? txn.duration_days ?? 30;
      const { data: cur } = await supabaseAdmin
        .from("blog_posts").select("expires_at, published_at").eq("id", postId).maybeSingle();
      // Only a post that Foxwood already approved once can go straight back live.
      if (meta?.renewal && cur?.published_at) {
        const base = meta.mode === "renew" && cur?.expires_at && new Date(cur.expires_at).getTime() > Date.now()
          ? new Date(cur.expires_at).getTime() : Date.now();
        const expires = new Date(base + days * 86400_000).toISOString();
        await supabaseAdmin.from("blog_post_purchases").update({
          status: "active", activated_at: new Date().toISOString(), expires_at: expires,
        }).eq("mpesa_transaction_id", txn.id);
        await supabaseAdmin.from("blog_posts").update({
          status: "published", package_id: txn.package_id, expires_at: expires,
          is_sponsored: pkg?.is_sponsored ?? false,
        }).eq("id", postId);
      } else {
        const expires = new Date(Date.now() + days * 86400_000).toISOString();
        await supabaseAdmin.from("blog_post_purchases").update({
          status: "active", activated_at: new Date().toISOString(), expires_at: expires,
        }).eq("mpesa_transaction_id", txn.id);
        await supabaseAdmin.from("blog_posts").update({
          package_id: txn.package_id, status: "pending_review", submitted_at: new Date().toISOString(), expires_at: expires,
          is_sponsored: pkg?.is_sponsored ?? false,
        }).eq("id", postId);
        const { alertBlogWaiting } = await import("./blog-alerts.server");
        await alertBlogWaiting(postId);
      }
    }

    await supabaseAdmin.from("notifications").insert({
      user_id: txn.user_id,
      type: "payment_success",
      title: "Payment received",
      body: `Your M-Pesa payment of KES ${txn.amount} was successful. ${receipt ? `Ref: ${receipt}` : ""}`,
    }).select().maybeSingle();
}

async function loadTxn(id: string) {
  const { data } = await supabaseAdmin.from("mpesa_transactions").select("*").eq("id", id).maybeSingle();
  return data;
}
