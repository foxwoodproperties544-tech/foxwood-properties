// Sends the alert emails waiting in public.email_outbox through Resend.
// It ignores whatever the caller sends: a call only means "check the queue now", so it needs no sign-in.
import { createClient } from "npm:@supabase/supabase-js@2";

const SITE = "https://www.foxwoodproperties.co.ke";
const FROM = "Foxwood Properties <alerts@foxwoodproperties.co.ke>";

type Row = { id: string; kind: string; recipient: string; reply_to: string | null; payload: Record<string, string | null> };

const esc = (v: unknown) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const oneLine = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, 120);

function build(r: Row) {
  const p = r.payload;
  const rows: [string, string | null][] =
    r.kind === "chat"
      ? [["From", p.name], ["Email", p.email]]
      : [["Property", p.property], ["Location", p.location], ["Price", p.price], ["Size", p.size], ["Type", p.type], ["Reference", p.reference],
        ["Customer", p.name], ["Phone", p.phone], ["Email", p.email], ["Wants to view on", p.preferred_date]];
  const heading = r.kind === "chat" ? "Someone is waiting on live chat" : r.kind === "test" ? "Test: your enquiry emails work" : "You have a new enquiry";
  const subject = r.kind === "chat" ? `Live chat message from ${oneLine(p.name)}`
    : r.kind === "test" ? "Test: Foxwood enquiry emails are working"
    : `New enquiry: ${oneLine(p.property)}${p.location ? `, ${oneLine(p.location)}` : ""} (from ${oneLine(p.name)})`;
  const link = SITE + (r.kind === "chat" ? "/admin/support" : "/dashboard/inquiries");
  const listing = p.path?.startsWith("/properties/") ? SITE + encodeURI(p.path) : null;
  const shown = rows.filter(([, v]) => v);
  const tip = r.kind === "chat" ? "" : r.reply_to ? "Reply to this email to answer the customer directly." : "";
  const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#1f2937">
<h1 style="font-size:20px;color:#0f7066">${esc(heading)}</h1>
<table style="font-size:15px;border-collapse:collapse">${shown.map(([k, v]) =>
    `<tr><td style="padding:6px 16px 6px 0;color:#6b7280;vertical-align:top">${esc(k)}</td><td style="padding:6px 0"><b>${esc(v)}</b></td></tr>`).join("")}</table>
<p style="background:#f1f7f6;border-radius:12px;padding:14px;font-size:15px;white-space:pre-wrap">${esc(p.message)}</p>
<p><a href="${link}" style="display:inline-block;background:#0f7066;color:#fff;text-decoration:none;padding:12px 20px;border-radius:999px;font-weight:bold">Open in Foxwood</a>${listing ? ` &nbsp; <a href="${esc(listing)}" style="color:#0f7066;font-weight:bold">See the property</a>` : ""}</p>
<p style="font-size:13px;color:#6b7280">${esc(tip)}</p></div>`;
  const text = [heading, "", ...shown.map(([k, v]) => `${k}: ${v}`), "", p.message ?? "", "", ...(listing ? [`Property: ${listing}`] : []), link, tip].join("\n");
  return { from: FROM, to: [r.recipient], subject, html, text, ...(r.reply_to ? { reply_to: r.reply_to } : {}) };
}

Deno.serve(async () => {
  const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
  const key = Deno.env.get("RESEND_API_KEY")?.trim();
  if (!key) return json({ ok: false, reason: "email key not set" });

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data, error } = await db.rpc("claim_email_outbox", { _limit: 10 });
  if (error) { console.error("claim failed", error.message); return json({ ok: false }, 500); }

  for (const r of (data ?? []) as Row[]) {
    let failure: string | null = null;
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": r.id },
        body: JSON.stringify(build(r)),
      });
      if (!res.ok) failure = `${res.status} ${(await res.text()).slice(0, 300)}`;
    } catch (e) { failure = String(e).slice(0, 300); }
    if (failure) console.error("send failed", r.id, failure);
    await db.from("email_outbox").update(failure ? { last_error: failure } : { sent_at: new Date().toISOString(), last_error: null }).eq("id", r.id);
  }
  return json({ ok: true });
});
