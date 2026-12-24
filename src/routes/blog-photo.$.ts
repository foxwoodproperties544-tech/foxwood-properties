import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

// Blog photos are kept in private storage. Visitors see them through this address,
// which only ever serves pictures from the blog folder.
const PATH = /^[0-9a-f-]{36}\/[a-z0-9-]{1,80}\.(jpg|png|webp)$/;
const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export const Route = createFileRoute("/blog-photo/$")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const missing = () => new Response("Photo not found", { status: 404, headers: { "Cache-Control": "no-store" } });
        const path = params._splat ?? "";
        if (!PATH.test(path)) return missing();
        const cache = (globalThis as any).caches?.default as Cache | undefined;
        const key = new URL(request.url);
        key.search = "";
        const hit = await cache?.match(key.toString()).catch(() => undefined);
        if (hit) return hit;

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await supabaseAdmin.storage.from("blog-images").download(path);
        if (error || !data || !TYPES.has(data.type)) return missing();
        const res = new Response(await data.arrayBuffer(), {
          headers: {
            "Content-Type": data.type,
            "Cache-Control": "public, max-age=31536000, immutable",
            "X-Content-Type-Options": "nosniff",
          },
        });
        await cache?.put(key.toString(), res.clone()).catch(() => {});
        return res;
      },
    },
  },
});
