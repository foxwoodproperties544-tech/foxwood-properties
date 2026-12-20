import { beforeEach, describe, expect, it, vi } from "vitest";

// Minimal in-memory stand-in for the database.
const db = vi.hoisted(() => ({ tables: {} as Record<string, any[]> }));
vi.mock("@/integrations/supabase/client.server", () => {
  const from = (t: string) => {
    const rows = (db.tables[t] ??= []);
    const filters: ((r: any) => boolean)[] = [];
    let patch: any = null;
    const run = () => {
      const hit = rows.filter((r) => filters.every((f) => f(r)));
      if (patch) hit.forEach((r) => Object.assign(r, patch));
      return hit;
    };
    const q: any = {
      select: () => q,
      eq: (k: string, v: any) => (filters.push((r) => r[k] === v), q),
      update: (p: any) => ((patch = p), q),
      insert: (p: any) => (rows.push(p), q),
      upsert: (p: any) => (rows.push(p), q),
      maybeSingle: async () => ({ data: run()[0] ? { ...run()[0] } : null, error: null }),
      then: (ok: any) => ok({ data: run(), error: null }),
    };
    // An update must run once only, or the pending guard cannot be observed.
    q.maybeSingle = async () => { const h = run(); return { data: h[0] ? { ...h[0] } : null, error: null }; };
    return q;
  };
  return { supabaseAdmin: { from, rpc: async () => ({ data: null, error: null }) } };
});

import { Route } from "@/routes/api/public/mpesa-callback";
import { initiateStkPush } from "@/lib/mpesa.server";
import { settlePayment, settleTillPayment } from "@/lib/payment-settlement.server";

const post = (body: unknown) =>
  (Route.options as any).server.handlers.POST({
    request: new Request("https://x/api", { method: "POST", body: JSON.stringify(body) }),
  });
const message = (over = {}) => ({
  Body: { stkCallback: {
    MerchantRequestID: "M1", CheckoutRequestID: "C1", ResultCode: 0, ResultDesc: "ok",
    CallbackMetadata: { Item: [{ Name: "MpesaReceiptNumber", Value: "FAKE123" }, { Name: "Amount", Value: 4500 }] }, ...over,
  } },
});
let safaricom: () => any;
const calls: string[] = [];

beforeEach(() => {
  calls.length = 0;
  Object.assign(process.env, {
    MPESA_CONSUMER_KEY: "k", MPESA_CONSUMER_SECRET: "s", MPESA_SHORTCODE: "1", MPESA_PASSKEY: "p",
    SUPABASE_URL: "u", SUPABASE_SERVICE_ROLE_KEY: "r",
  });
  db.tables = {
    mpesa_transactions: [{
      id: "t1", user_id: "u1", purpose: "upgrade_tier", tier: "pro", amount: 4500, status: "pending",
      merchant_request_id: "M1", checkout_request_id: "C1", raw_callback: null,
    }],
    tier_plans: [{ slug: "pro", duration_days: 30, listing_quota: 60 }],
    profiles: [{ id: "u1", tier: "free", tier_expires_at: null }],
  };
  vi.stubGlobal("setTimeout", (f: () => void) => { f(); return 0; });
  vi.stubGlobal("fetch", async (url: string) => {
    calls.push(url);
    return url.includes("/oauth/") ? Response.json({ access_token: "a" }) : safaricom();
  });
});
const confirmed = (ResultCode: string) => () =>
  Response.json({ ResponseCode: "0", CheckoutRequestID: "C1", ResultCode, ResultDesc: "d" });
const profile = () => db.tables.profiles[0];
const txn = () => db.tables.mpesa_transactions[0];

describe("M-Pesa settlement", () => {
  it("ignores a forged success message while Safaricom has no payment", async () => {
    safaricom = () => Response.json({ errorCode: "500.001.1001", errorMessage: "processing" }, { status: 500 });
    await post(message());
    expect(profile().tier).toBe("free");
    expect(txn().status).toBe("pending");
  });
  it("marks a forged success as cancelled when Safaricom says it was cancelled", async () => {
    safaricom = confirmed("1032");
    await post(message());
    expect(profile().tier).toBe("free");
    expect(txn().status).toBe("cancelled");
    expect(txn().mpesa_receipt).toBeNull();
  });
  it("activates the plan once when Safaricom confirms, even if the message repeats", async () => {
    safaricom = confirmed("0");
    await post(message());
    const until = profile().tier_expires_at;
    expect(profile().tier).toBe("pro");
    expect(txn().mpesa_receipt).toBe("FAKE123");
    await post(message());
    await settlePayment("C1");
    expect(profile().tier_expires_at).toBe(until);
    expect(db.tables.notifications).toHaveLength(1);
  });
  it("activates a confirmed payment whose message never arrived", async () => {
    safaricom = confirmed("0");
    expect(await settlePayment("C1")).toBe("success");
    expect(profile().tier).toBe("pro");
  });
  it("ignores unknown or mismatched payments without calling Safaricom", async () => {
    safaricom = confirmed("0");
    await post(message({ CheckoutRequestID: "OTHER" }));
    await post(message({ MerchantRequestID: "WRONG" }));
    expect(calls).toHaveLength(0);
    expect(txn().status).toBe("pending");
  });
  it("leaves the payment pending when Safaricom cannot be reached", async () => {
    safaricom = () => { throw new Error("down"); };
    expect(await settlePayment("C1")).toBe("pending");
    expect(profile().tier).toBe("free");
  });
  it("does not prompt a customer when the server cannot record payments", async () => {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    await expect(initiateStkPush({ phone: "0712345678", amount: 1, accountReference: "a", description: "d", callbackUrl: "c" }))
      .rejects.toThrow("Payments are not available yet");
    expect(calls).toHaveLength(0);
  });
  it("never confirms a till payment by itself, and confirms it once when staff do", async () => {
    safaricom = confirmed("0");
    Object.assign(txn(), { checkout_request_id: "till-1", claimed_code: "TLK4X7Y2Z1" });
    expect(await settlePayment("till-1")).toBe("pending");
    expect(calls).toHaveLength(0);
    expect(profile().tier).toBe("free");
    const go = (code: string) => settleTillPayment({ id: "t1", code, approve: true, adminId: "a" });
    await expect(go("TLK4X7Y2Z9")).rejects.toThrow("changed");
    expect(txn().status).toBe("pending");
    await go("TLK4X7Y2Z1");
    expect(txn().mpesa_receipt).toBe("TLK4X7Y2Z1");
    const until = profile().tier_expires_at;
    expect(profile().tier).toBe("pro");
    await expect(go("TLK4X7Y2Z1")).rejects.toThrow();
    expect(profile().tier_expires_at).toBe(until);
  });
  it("gives nothing when staff cannot find the payment", async () => {
    Object.assign(txn(), { checkout_request_id: "till-1", claimed_code: "TLK4X7Y2Z1" });
    await settleTillPayment({ id: "t1", code: "TLK4X7Y2Z1", approve: false, adminId: "a" });
    expect(txn().status).toBe("failed");
    expect(txn().mpesa_receipt).toBeNull();
    expect(profile().tier).toBe("free");
  });
  it("asks for a till payment, without calling Safaricom, until live details are set", async () => {
    const r = await initiateStkPush({ phone: "0712345678", amount: 1, accountReference: "a", description: "d", callbackUrl: "c" });
    expect(r.CheckoutRequestID).toMatch(/^till-/);
    expect(calls).toHaveLength(0);
  });
});
