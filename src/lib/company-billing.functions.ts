import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { COMPANY_PAGE_MARKER, COMPANY_PAGE_PRICE } from "./company-pages";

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
