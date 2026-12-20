import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

async function assertAdmin(context: { supabase: any; userId: string }) {
  const { data } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (!data) throw new Error("Admins only");
}

/** "prompt": M-Pesa asks the customer's phone. "till": the customer pays the till and sends the code. */
export const getPaymentMode = createServerFn({ method: "GET" }).handler(async (): Promise<{ mode: "prompt" | "till" }> => {
  const { mpesaLive } = await import("./mpesa.server");
  return { mode: mpesaLive() ? "prompt" : "till" };
});

/** Payments whose code is waiting for a check, and the latest ones already decided. */
export const listTillPayments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { data, error } = await db.from("mpesa_transactions")
      .select("id, user_id, amount, phone_number, purpose, tier, status, claimed_code, claimed_at, mpesa_receipt, result_desc, updated_at, property_id, metadata")
      .like("checkout_request_id", "till-%").not("claimed_code", "is", null)
      .order("claimed_at", { ascending: false }).limit(500);
    if (error) throw new Error(error.message);
    const rows = data ?? [];
    const userIds = [...new Set(rows.map((r) => r.user_id))];
    const propIds = [...new Set(rows.map((r) => r.property_id).filter((x): x is string => !!x))];
    const [{ data: people }, { data: props }] = await Promise.all([
      userIds.length ? db.from("profiles").select("id, full_name, company_name").in("id", userIds) : Promise.resolve({ data: [] as any[] }),
      propIds.length ? db.from("properties").select("id, title").in("id", propIds) : Promise.resolve({ data: [] as any[] }),
    ]);
    return rows.map((r) => {
      const person = people?.find((p) => p.id === r.user_id);
      return {
        id: r.id, amount: Number(r.amount), phone: r.phone_number, purpose: r.purpose as string, tier: r.tier, status: r.status as string,
        code: r.claimed_code!, sentAt: r.claimed_at!, decidedAt: r.updated_at, note: r.result_desc,
        name: person?.full_name || person?.company_name || "No name",
        about: props?.find((p) => p.id === r.property_id)?.title ?? ((r.metadata as any)?.slug as string | undefined) ?? null,
        // The same code sent for two payments: only one of them can be real.
        repeated: rows.some((o) => o.id !== r.id && o.claimed_code === r.claimed_code && o.status !== "failed"),
      };
    });
  });

export const decideTillPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({
    id: z.string().uuid(), code: z.string().min(10).max(10), approve: z.boolean(), note: z.string().trim().max(300).optional(),
  }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { settleTillPayment } = await import("./payment-settlement.server");
    await settleTillPayment({ ...data, adminId: context.userId });
    return { ok: true };
  });

/** Packages this person already paid for that still have room for another listing. */
export const getMyPackageSlots = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.rpc("package_slots", { _user: context.userId });
    if (error) throw new Error(error.message);
    return (data ?? []).map((s) => ({ txnId: s.txn_id, name: s.package_name, left: s.slots_left, until: s.until }));
  });

export const usePackageSlotForListing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ propertyId: z.string().uuid(), txnId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.rpc("use_package_slot", { _user: context.userId, _property: data.propertyId, _txn: data.txnId });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
