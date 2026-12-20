// Server-only M-Pesa Daraja helpers. Never import from client code.
// Uses STK Push (Lipa Na M-Pesa Online).

const SANDBOX = "https://sandbox.safaricom.co.ke";
const PROD = "https://api.safaricom.co.ke";

function baseUrl() {
  return (process.env.MPESA_ENV ?? "sandbox").toLowerCase() === "production" ? PROD : SANDBOX;
}

/** True once Foxwood's own live M-Pesa details are in place. Until then customers pay the till by hand. */
export const mpesaLive = () =>
  (process.env.MPESA_ENV ?? "").toLowerCase() === "production" &&
  !!process.env.MPESA_CONSUMER_KEY && !!process.env.MPESA_CONSUMER_SECRET && !!process.env.MPESA_SHORTCODE && !!process.env.MPESA_PASSKEY;

/** Kenyan phone → 2547XXXXXXXX */
export function normalizeKePhone(input: string): string {
  const s = input.replace(/\D/g, "");
  if (s.startsWith("254")) return s;
  if (s.startsWith("0") && s.length === 10) return "254" + s.slice(1);
  if (s.startsWith("7") || s.startsWith("1")) return "254" + s;
  return s;
}

async function getAccessToken(): Promise<string> {
  const key = process.env.MPESA_CONSUMER_KEY;
  const secret = process.env.MPESA_CONSUMER_SECRET;
  if (!key || !secret) throw new Error("M-Pesa consumer credentials not configured");
  const auth = Buffer.from(`${key}:${secret}`).toString("base64");
  const res = await fetch(`${baseUrl()}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${auth}` },
  });
  if (!res.ok) throw new Error(`M-Pesa auth failed: ${res.status} ${await res.text()}`);
  const json = (await res.json()) as { access_token: string };
  return json.access_token;
}

/** YYYYMMDDHHmmss in Kenyan time (UTC+3), whatever timezone the server runs in. */
function timestamp(): string {
  return new Date(Date.now() + 3 * 3600_000).toISOString().replace(/\D/g, "").slice(0, 14);
}

function credentials() {
  const shortcode = process.env.MPESA_SHORTCODE;
  const passkey = process.env.MPESA_PASSKEY;
  if (!shortcode || !passkey) throw new Error("M-Pesa shortcode / passkey not configured");
  const ts = timestamp();
  return { shortcode, ts, password: Buffer.from(`${shortcode}${passkey}${ts}`).toString("base64") };
}

export type StkPushInput = {
  phone: string;
  amount: number;
  accountReference: string;
  description: string;
  callbackUrl: string;
};

export type StkPushResponse = {
  MerchantRequestID: string;
  CheckoutRequestID: string;
  ResponseCode: string;
  ResponseDescription: string;
  CustomerMessage: string;
};

export async function initiateStkPush(input: StkPushInput): Promise<StkPushResponse> {
  // Never prompt a customer to pay if the server could not record the payment.
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Payments are not available yet. Please contact support.");
  }
  if (!mpesaLive()) {
    // No automatic payments yet: record a request that the customer pays to the till.
    return {
      MerchantRequestID: `m-${crypto.randomUUID()}`, CheckoutRequestID: `till-${crypto.randomUUID()}`,
      ResponseCode: "0", ResponseDescription: "Pay the till", CustomerMessage: "Follow the steps to pay the till",
    };
  }
  const { shortcode, ts, password } = credentials();
  const token = await getAccessToken();
  const body = {
    BusinessShortCode: shortcode,
    Password: password,
    Timestamp: ts,
    TransactionType: "CustomerPayBillOnline",
    Amount: Math.round(input.amount),
    PartyA: normalizeKePhone(input.phone),
    PartyB: shortcode,
    PhoneNumber: normalizeKePhone(input.phone),
    CallBackURL: input.callbackUrl,
    AccountReference: input.accountReference.slice(0, 12),
    TransactionDesc: input.description.slice(0, 40),
  };
  const res = await fetch(`${baseUrl()}/mpesa/stkpush/v1/processrequest`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as StkPushResponse & { errorMessage?: string };
  if (!res.ok || json.ResponseCode !== "0") {
    throw new Error(json.errorMessage ?? json.ResponseDescription ?? "STK Push failed");
  }
  return json;
}

export type StkResult =
  /** Safaricom gave a final answer. resultCode 0 means the customer paid. */
  | { final: true; resultCode: number; resultDesc: string }
  /** Still in progress, or Safaricom could not be reached. Try again later. */
  | { final: false; reason: string };

/** Ask Safaricom directly what happened to an STK push. The only proof of payment we trust. */
export async function queryStkStatus(checkoutRequestId: string): Promise<StkResult> {
  try {
    const { shortcode, ts, password } = credentials();
    const token = await getAccessToken();
    const res = await fetch(`${baseUrl()}/mpesa/stkpushquery/v1/query`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        BusinessShortCode: shortcode,
        Password: password,
        Timestamp: ts,
        CheckoutRequestID: checkoutRequestId,
      }),
    });
    const json = (await res.json()) as {
      ResponseCode?: string;
      CheckoutRequestID?: string;
      ResultCode?: string | number;
      ResultDesc?: string;
      errorMessage?: string;
    };
    const raw = json.ResultCode;
    const code = raw === undefined || raw === null || raw === "" ? NaN : Number(raw);
    if (
      !res.ok ||
      String(json.ResponseCode) !== "0" ||
      json.CheckoutRequestID !== checkoutRequestId ||
      !Number.isInteger(code)
    ) {
      return { final: false, reason: json.errorMessage ?? "No final answer from Safaricom" };
    }
    // 4999 = "still under processing"
    if (code === 4999) return { final: false, reason: json.ResultDesc ?? "Still processing" };
    return { final: true, resultCode: code, resultDesc: json.ResultDesc ?? "" };
  } catch (e) {
    return { final: false, reason: e instanceof Error ? e.message : "Safaricom unreachable" };
  }
}
