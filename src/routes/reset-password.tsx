import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { friendlyAuthError } from "@/lib/auth-helpers";

export const Route = createFileRoute("/reset-password")({
  component: ResetPassword,
  head: () => ({
    meta: [{ title: "Set a new password — Foxwood Properties" }, { name: "robots", content: "noindex" }],
  }),
});

/** Opened from the link in the password reset email, which signs the person in. */
function ResetPassword() {
  const navigate = useNavigate();
  const [ready, setReady] = useState<"checking" | "ok" | "invalid">("checking");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data }) => setReady(data.session ? "ok" : "invalid"))
      .catch(() => setReady("invalid"));
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password !== again) return setError("The two passwords do not match.");
    setLoading(true);
    setError(null);
    const { error: err } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (err) return setError(friendlyAuthError(err));
    toast.success("Your new password is saved.");
    navigate({ to: "/dashboard" });
  }

  const input = "w-full rounded-lg border border-border bg-field px-4 py-3 text-sm";
  return (
    <div className="container-page mx-auto max-w-md py-16">
      <h1 className="text-center text-3xl font-bold">Set a new password</h1>
      {ready === "checking" && <p className="mt-4 text-center text-sm text-muted-foreground">Checking your link…</p>}
      {ready === "invalid" && (
        <div className="mt-4 text-center">
          <p className="text-sm text-muted-foreground">This link has expired or was already used. Please ask for a new one.</p>
          <Link to="/auth" className="btn-primary btn-primary-hover mt-6 inline-flex">Go to sign in</Link>
        </div>
      )}
      {ready === "ok" && (
        <form onSubmit={submit} className="mt-6 space-y-3">
          {error && (
            <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</p>
          )}
          <input type="password" required minLength={6} autoComplete="new-password" aria-label="New password" placeholder="New password (min 6 chars)" value={password} onChange={(e) => setPassword(e.target.value)} className={input} />
          <input type="password" required minLength={6} autoComplete="new-password" aria-label="Type it again" placeholder="Type it again" value={again} onChange={(e) => setAgain(e.target.value)} className={input} />
          <button disabled={loading} className="btn-primary btn-primary-hover w-full !py-3">{loading ? "Please wait..." : "Save password"}</button>
        </form>
      )}
    </div>
  );
}
