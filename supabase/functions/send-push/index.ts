// Sends waiting app notifications to phones and laptops.
// It ignores whatever the caller sends: a call only means "check the queue now", so it needs no sign-in.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

type Row = { id: number; subscription_id: string; endpoint: string; p256dh: string; auth: string; type: string; title: string; body: string | null; link: string | null; unread: number };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });

Deno.serve(async () => {
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  // The keys are made here once and never leave the database, so nobody has to handle them.
  const read = () => db.from("push_keys").select("public_key, private_key").eq("id", 1).maybeSingle();
  let { data: keys, error: keyError } = await read();
  if (!keys && !keyError) {
    const made = webpush.generateVAPIDKeys();
    await db.from("push_keys").upsert({ id: 1, public_key: made.publicKey, private_key: made.privateKey }, { onConflict: "id", ignoreDuplicates: true });
    ({ data: keys, error: keyError } = await read());
  }
  if (keyError || !keys) { console.error("keys not available", keyError?.message); return json({ ok: false }, 500); }

  const { data, error } = await db.rpc("claim_push_outbox", { _limit: 100 });
  if (error) { console.error("claim failed", error.message); return json({ ok: false }, 500); }
  const rows = (data ?? []) as Row[];

  const sendOne = async (r: Row) => {
    try {
      const req = webpush.generateRequestDetails(
        { endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } },
        JSON.stringify({ title: r.title.slice(0, 120), body: (r.body ?? "").slice(0, 240), link: r.link ?? "/dashboard/account", tag: `${r.type}:${r.link ?? ""}`, unread: Number(r.unread) }),
        { vapidDetails: { subject: "mailto:info@foxwoodproperties.co.ke", publicKey: keys!.public_key, privateKey: keys!.private_key }, TTL: 86400, urgency: "high", contentEncoding: "aes128gcm" },
      );
      const headers = { ...req.headers } as Record<string, string>;
      delete headers["Content-Length"];
      const res = await fetch(req.endpoint, { method: "POST", headers, body: new Uint8Array(req.body), redirect: "manual", signal: AbortSignal.timeout(10_000) });
      const reply = res.ok ? "" : (await res.text()).slice(0, 200);
      if (res.ok) await db.from("push_outbox").delete().eq("id", r.id);
      // The person removed the app or switched notifications off on that device.
      else if (res.status === 404 || res.status === 410) await db.from("push_subscriptions").delete().eq("id", r.subscription_id);
      else console.error("push failed", r.id, res.status, reply);
      return res.ok;
    } catch (e) { console.error("push failed", r.id, String(e).slice(0, 200)); return false; }
  };
  let sent = 0;
  for (let i = 0; i < rows.length; i += 20) sent += (await Promise.all(rows.slice(i, i + 20).map(sendOne))).filter(Boolean).length;
  return json({ ok: true, sent });
});
