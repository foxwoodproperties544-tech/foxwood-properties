import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { COMPANY_PAGE_MARKER, COMPANY_PAGE_PRICE } from "./company-pages";
import { POSITIONS, POSITION_KINDS, positionMarker } from "./company-positions";

/** Asks the manager's phone for one month's payment. The page is unlocked only after the payment is confirmed. */
export const startCompanyPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ slug: z.string().regex(/^[a-z0-9-]{2,120}$/), phone: z.string().min(9).max(16) }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: mine, error: mineError } = await context.supabase.rpc("my_company_pages");
    if (mineError) throw new Error(mineError.message);
    if (!mine?.some((m) => m.slug === data.slug)) throw new Error("You do not manage this company.");

    const { initiateStkPush, normalizeKePhone } = await import("./mpesa.server");
    const stk = await initiateStkPush({
      phone: data.phone,
      amount: COMPANY_PAGE_PRICE,
      accountReference: "FXCOMPANY",
      description: "Company page, 1 month",
      callbackUrl: `${process.env.SITE_URL ?? "https://www.foxwoodproperties.co.ke"}/api/public/mpesa-callback`,
    });
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("mpesa_transactions").insert({
      user_id: context.userId,
      phone_number: normalizeKePhone(data.phone),
      amount: COMPANY_PAGE_PRICE,
      purpose: "other",
      tier: COMPANY_PAGE_MARKER,
      duration_days: 30,
      metadata: { slug: data.slug },
      merchant_request_id: stk.MerchantRequestID,
      checkout_request_id: stk.CheckoutRequestID,
      status: "pending",
    });
    if (error) throw error;
    return { checkoutRequestId: stk.CheckoutRequestID };
  });

/** One month of a paid place in the directory. Positions 1 to 3 have one holder at a time. */
export const startCompanyPosition = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({
    slug: z.string().regex(/^[a-z0-9-]{2,120}$/), kind: z.enum(POSITION_KINDS), phone: z.string().min(9).max(16),
  }).parse(d))
  .handler(async ({ data, context }) => {
    // Also refuses anyone who does not manage this company.
    const { data: offers, error: offerError } = await context.supabase.rpc("company_position_offers", { _slug: data.slug });
    if (offerError) throw new Error(offerError.message);
    const offer = offers?.find((o) => o.kind === data.kind);
    if (!offer || offer.taken_until || offer.held) throw new Error("Another company has this position now. Please choose another one.");

    const { initiateStkPush, normalizeKePhone } = await import("./mpesa.server");
    const { name, price } = POSITIONS[data.kind];
    const stk = await initiateStkPush({
      phone: data.phone, amount: price, accountReference: "FXPOSITION", description: `${name}, 1 month`,
      callbackUrl: `${process.env.SITE_URL ?? "https://www.foxwoodproperties.co.ke"}/api/public/mpesa-callback`,
    });
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("mpesa_transactions").insert({
      user_id: context.userId, phone_number: normalizeKePhone(data.phone), amount: price, purpose: "other",
      tier: positionMarker(data.kind), duration_days: 30, metadata: { slug: data.slug },
      merchant_request_id: stk.MerchantRequestID, checkout_request_id: stk.CheckoutRequestID, status: "pending",
    });
    if (error) throw error;
    return { checkoutRequestId: stk.CheckoutRequestID };
  });
