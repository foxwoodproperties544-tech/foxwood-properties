import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

async function assertAdmin(context: { supabase: any; userId: string }) {
  const { data } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (!data) throw new Error("Admins only");
}

/** Admin: every comment on the blog, newest first, with the article and any reports. */
export const adminListBlogComments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    // Commenters' emails stay private, so they are not read here.
    const { data, error } = await context.supabase.from("blog_comments")
      .select("id, post_id, parent_id, author_name, body, status, report_count, created_at, blog_posts(title, slug, status), blog_comment_reports(reason)")
      .order("created_at", { ascending: false }).limit(500);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

/** Admin: show, hide or delete a comment, or keep a reported one. */
export const adminModerateBlogComment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), action: z.enum(["approve", "hide", "delete", "keep"]) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const table = context.supabase.from("blog_comments");
    const { data: rows, error } = data.action === "delete"
      ? await table.delete().eq("id", data.id).select("author_name")
      : await table.update(data.action === "keep" ? { report_count: 0 } : { status: data.action === "approve" ? "approved" : "rejected" }).eq("id", data.id).select("author_name");
    if (error) throw new Error(error.message);
    if (!rows?.length) throw new Error("This comment no longer exists.");
    const { writeAudit } = await import("./audit.server");
    await writeAudit({
      actorId: context.userId, actorEmail: (context.claims as any)?.email ?? null, action: `blog_comment.${data.action}`,
      entityType: "blog_comment", entityId: data.id, summary: `Blog comment by ${rows[0].author_name}: ${data.action}`,
    });
    return { ok: true };
  });

/** Admin: answer a comment as Foxwood Team. The comment itself is approved too, so readers see both. */
export const adminReplyBlogComment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), body: z.string().trim().min(2).max(4000) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { data: parent, error: readError } = await context.supabase.from("blog_comments").select("id, post_id, status").eq("id", data.id).maybeSingle();
    if (readError) throw new Error(readError.message);
    if (!parent) throw new Error("This comment no longer exists.");
    if (parent.status !== "approved") {
      const { error } = await context.supabase.from("blog_comments").update({ status: "approved" }).eq("id", parent.id);
      if (error) throw new Error(error.message);
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("blog_comments").insert({
      post_id: parent.post_id, parent_id: parent.id, author_id: context.userId, author_name: "Foxwood Team", body: data.body, status: "approved",
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
