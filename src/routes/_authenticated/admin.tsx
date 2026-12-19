import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import { useRoles } from "@/hooks/use-role";

/** One admin check in front of every /admin page. The server and database check again. */
export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({ meta: [{ title: "Admin — Foxwood Properties" }, { name: "robots", content: "noindex" }] }),
  component: AdminGate,
});

function AdminGate() {
  const { isAdmin, loading } = useRoles();
  if (loading) return <div className="container-page py-16 text-sm text-muted-foreground">Loading…</div>;
  if (isAdmin) return <Outlet />;
  return (
    <div className="container-page py-16 max-w-lg text-center">
      <ShieldCheck className="h-12 w-12 mx-auto text-primary" />
      <h1 className="text-2xl font-bold mt-4">Admin access required</h1>
      <p className="text-sm text-muted-foreground mt-2">This area is for Foxwood administrators only.</p>
      <Link to="/" className="btn-ghost mt-6 inline-flex">Back home</Link>
    </div>
  );
}
