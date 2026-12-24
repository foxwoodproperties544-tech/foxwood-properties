import { supabaseAdmin } from "@/integrations/supabase/client.server";

/** Tells the admins, on the website and by email, that a customer's post is waiting. A failed alert never blocks the post. */
export async function alertBlogWaiting(postId: string) {
  try {
    const { data: post } = await supabaseAdmin.from("blog_posts").select("title, author_id").eq("id", postId).maybeSingle();
    if (!post) return;
    const { data: writer } = post.author_id
      ? await supabaseAdmin.from("profiles").select("full_name").eq("id", post.author_id).maybeSingle() : { data: null };
    const { error } = await supabaseAdmin.rpc("queue_alert", {
      _kind: "payment" /* the email list only accepts known kinds; the heading below is what people see */, _owner: null as any, _reply_to: null as any,
      _title: "A blog post is waiting for your review", _body: post.title,
      _payload: {
        ref: postId, heading: "A blog post is waiting for your review", item: post.title, name: writer?.full_name || "A customer",
        message: "Read it, then press Approve & publish, or ask the writer for changes.",
      },
      _link: "/admin/blog",
    });
    if (error) console.error("[blog] alert not sent", error.message);
  } catch (e) { console.error("[blog] alert not sent", e); }
}

/** Emails the writer about a decision. The website notification is sent by the database. */
export async function emailBlogWriter(i: { postId: string; writerId: string | null; actorId: string; title: string; heading: string; message: string; link?: string }) {
  if (!i.writerId || i.writerId === i.actorId) return;
  try {
    const { error } = await supabaseAdmin.rpc("email_party", {
      _kind: "payment_update", _to: i.writerId, _ref: i.postId, _link: i.link ?? "/dashboard/blog",
      _payload: { heading: i.heading, item: i.title, message: i.message },
    });
    if (error) console.error("[blog] email not queued", error.message);
  } catch (e) { console.error("[blog] email not queued", e); }
}
