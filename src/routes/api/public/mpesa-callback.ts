import { createFileRoute } from "@tanstack/react-router";

type Callback = {
  Body?: { stkCallback?: { MerchantRequestID?: string; CheckoutRequestID?: string } };
};

const accepted = () => Response.json({ ResultCode: 0, ResultDesc: "Accepted" });

/**
 * Anyone can POST here, so nothing in the message is trusted. It only tells us which
 * payment to look at; settlePayment() then asks Safaricom what really happened.
 */
export const Route = createFileRoute("/api/public/mpesa-callback")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let payload: Callback;
        try { payload = (await request.json()) as Callback; } catch { return accepted(); }

        const stk = payload?.Body?.stkCallback;
        if (typeof stk?.CheckoutRequestID !== "string" || typeof stk.MerchantRequestID !== "string") return accepted();

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { settlePayment } = await import("@/lib/payment-settlement.server");

        const { data: txn } = await supabaseAdmin
          .from("mpesa_transactions").select("id, status, merchant_request_id")
          .eq("checkout_request_id", stk.CheckoutRequestID).maybeSingle();
        if (!txn || txn.status !== "pending" || txn.merchant_request_id !== stk.MerchantRequestID) return accepted();

        // Keep the message for the receipt number and support queries.
        await supabaseAdmin.from("mpesa_transactions")
          .update({ raw_callback: JSON.parse(JSON.stringify(payload)) })
          .eq("id", txn.id).eq("status", "pending");

        // Safaricom can take a moment to report the final state. If it is still not
        // ready, the customer's screen and the scheduled scan check again.
        for (let i = 0; i < 3; i++) {
          if ((await settlePayment(stk.CheckoutRequestID)) !== "pending") break;
          if (i < 2) await new Promise((r) => setTimeout(r, 2000));
        }
        return accepted();
      },
    },
  },
});
