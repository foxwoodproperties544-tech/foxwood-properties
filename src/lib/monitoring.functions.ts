import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Everything here reads with full rights, so every function must check for an admin first.
async function assertAdmin(context: { supabase: any; userId: string }) {
  const { data } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (!data) throw new Error("Admins only");
}

export const getSystemMetrics = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const now = new Date().toISOString();
    const [logs, properties, users, inquiries, buckets, emails] = await Promise.all([
      supabaseAdmin.from("system_logs").select("*").order("created_at", { ascending: false }).limit(50),
      supabaseAdmin.from("properties").select("id", { count: "exact", head: true }).eq("status", "published"),
      supabaseAdmin.from("profiles").select("id", { count: "exact", head: true }),
      supabaseAdmin.from("inquiries").select("id", { count: "exact", head: true }),
      supabaseAdmin.storage.listBuckets(),
      supabaseAdmin.from("email_outbox").select("id", { count: "exact", head: true })
        .is("sent_at", null).lt("created_at", new Date(Date.now() - 30 * 60_000).toISOString()),
    ]);
    // Checked now, each time the page loads.
    const check = (service: string, ok: boolean) => ({ service, status: ok ? "up" : "down", last_check: now });
    return {
      logs: logs.data ?? [],
      health: [
        check("database", !properties.error && !users.error),
        check("photo storage", !buckets.error),
        check("emails", !emails.error && !emails.count),
      ],
      stats: { properties: properties.count ?? 0, users: users.count ?? 0, inquiries: inquiries.count ?? 0 },
    };
  });

export const exportDataBackup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const tables = ["properties", "profiles", "inquiries", "blog_posts"] as const;
    const backup: Record<string, unknown> = {};
    for (const table of tables) {
      const { data, error } = await supabaseAdmin.from(table).select("*").limit(1000);
      if (error) throw new Error(`Backup failed at ${table}`);
      backup[table] = data ?? [];
    }
    const { writeAudit } = await import("./audit.server");
    await writeAudit({
      actorId: context.userId, actorEmail: (context.claims as any)?.email ?? null,
      action: "backup.export", entityType: "system", entityId: null as any, summary: "Downloaded a data backup",
    });
    return { filename: `foxwood_backup_${new Date().toISOString().split("T")[0]}.json`, content: JSON.stringify(backup, null, 2) };
  });
