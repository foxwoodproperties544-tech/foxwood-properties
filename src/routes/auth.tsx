import { createFileRoute, useNavigate, useRouter, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { takeNext } from "@/lib/after-sign-in";
import { friendlyAuthError, useGoogleSignInEnabled } from "@/lib/auth-helpers";
import { Building2, User } from "lucide-react";
import { SupportBanner } from "@/components/site/SupportBanner";

export const Route = createFileRoute("/auth")({
  component: AuthPage,
  head: () => ({ meta: [{ title: "Sign in — Foxwood Properties" }] }),
});

type AccountType = "customer" | "agent";

const ACCOUNT_TYPES = [
  { value: "customer", label: "Customer", hint: "I want to buy, rent or book", icon: User },
  { value: "agent", label: "Agent / Company", hint: "I want to list properties", icon: Building2 },
] as const;

function AuthPage() {
  const [accountType, setAccountType] = useState<AccountType | null>(null);
  const [company, setCompany] = useState("");
  const [mode, setMode] = useState<"signin" | "signup" | "forgot">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [refCode, setRefCode] = useState<string>("");
  const [loading, setLoading] = useState(false);
  // Shown after an email has been sent (account confirmation or password reset).
  const [notice, setNotice] = useState<{ kind: "confirm" | "reset"; email: string } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const googleEnabled = useGoogleSignInEnabled();
  const navigate = useNavigate();
  const router = useRouter();

  function chooseType(next: AccountType) {
    setAccountType(next);
    setFormError(null);
    try { localStorage.setItem("foxwood_account_type", next); } catch {}
  }

  useEffect(() => {
    // Returning visitors keep the choice they made last time on this device.
    try {
      const saved = localStorage.getItem("foxwood_account_type");
      if (saved === "customer" || saved === "agent") setAccountType(saved);
    } catch {}
    // A used or expired email link comes back with the reason in the address.
    const hash = new URLSearchParams(window.location.hash.slice(1));
    if (hash.get("error_code") || hash.get("error")) {
      setFormError("That email link has expired or was already used. Sign in, or ask for a new link below.");
    }
    // Capture ?ref= from URL, persist for later
    const params = new URLSearchParams(window.location.search);
    const r = params.get("ref");
    if (r) {
      const clean = r.trim().toUpperCase().slice(0, 12);
      setRefCode(clean);
      try { localStorage.setItem("foxwood_ref", clean); } catch {}
      setMode("signup");
    } else {
      try {
        const stored = localStorage.getItem("foxwood_ref");
        if (stored) setRefCode(stored);
      } catch {}
    }
    supabase.auth.getSession().then(async ({ data }) => {
      if (data.session) {
        // Attribute referrer if we still have one stashed
        try {
          const stored = localStorage.getItem("foxwood_ref");
          if (stored) {
            await supabase.rpc("claim_referral" as any, { _code: stored });
            localStorage.removeItem("foxwood_ref");
          }
        } catch {}
        navigate({ to: (takeNext() ?? "/dashboard") as any });
      }
    });
  }, [navigate]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (mode !== "forgot" && !accountType) {
      setFormError("First choose Customer or Agent / Company above.");
      return;
    }
    setLoading(true);
    setFormError(null);
    try {
      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setNotice({ kind: "reset", email });
        return;
      }
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email, password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth`,
            data: {
              full_name: fullName,
              referred_by_code: refCode || undefined,
              account_type: accountType,
              company_name: accountType === "agent" ? company.trim() || undefined : undefined,
            },
          },
        });
        if (error) throw error;
        try { localStorage.removeItem("foxwood_ref"); } catch {}
        // No session means the address must be confirmed from the email first.
        if (!data.session) {
          setNotice({ kind: "confirm", email });
          return;
        }
        toast.success("Account created! You are signed in.");
      } else {
        const { data: signedIn, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        // Attempt post-hoc referral attribution
        try {
          const stored = localStorage.getItem("foxwood_ref");
          if (stored) {
            await supabase.rpc("claim_referral" as any, { _code: stored });
            localStorage.removeItem("foxwood_ref");
          }
        } catch {}
        toast.success("Welcome back!");
        if (accountType === "agent") {
          // A customer account is offered the switch before the agent dashboard opens.
          const { data: roles, error: rolesError } = await supabase
            .from("user_roles").select("role").eq("user_id", signedIn.user.id);
          const canList = !!rolesError || (roles ?? []).some((r) => r.role === "agent" || r.role === "admin");
          router.invalidate();
          navigate({ to: (takeNext() ?? (canList ? "/dashboard" : "/dashboard/become-agent")) as any });
          return;
        }
      }
      router.invalidate();
      navigate({ to: (takeNext() ?? (accountType === "customer" ? "/dashboard/account" : "/dashboard")) as any });
    } catch (err: any) {
      setFormError(friendlyAuthError(err));
    } finally {
      setLoading(false);
    }
  }

  async function google() {
    if (!accountType) {
      setFormError("First choose Customer or Agent / Company above.");
      return;
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      // Agents land on the switch page (it forwards existing agents to their dashboard);
      // customers land on their account page, the same as after an email sign-in.
      options: { redirectTo: `${window.location.origin}${accountType === "agent" ? "/dashboard/become-agent" : "/dashboard/account"}` },
    });
    if (error) toast.error(error.message ?? "Google sign-in failed");
  }

  async function resendConfirmation() {
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: notice?.email ?? email,
      options: { emailRedirectTo: `${window.location.origin}/auth` },
    });
    if (error) toast.error(friendlyAuthError(error));
    else toast.success("Email sent again. Check your inbox and spam folder.");
  }

  function switchMode(next: "signin" | "signup" | "forgot") {
    setMode(next);
    setNotice(null);
    setFormError(null);
  }

  if (notice) {
    return (
      <div className="container-page py-16 max-w-md mx-auto text-center">
        <h1 className="text-3xl font-bold">Check your email</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          {notice.kind === "confirm"
            ? <>We sent a link to <span className="font-semibold text-foreground">{notice.email}</span>. Open it to confirm your account, then sign in.</>
            : <>If <span className="font-semibold text-foreground">{notice.email}</span> has an account, a link to set a new password is on its way.</>}
        </p>
        <p className="mt-2 text-sm text-muted-foreground">Can't see it? Check your spam folder.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {notice.kind === "confirm" && (
            <button type="button" onClick={resendConfirmation} className="btn-ghost">Send it again</button>
          )}
          <button type="button" onClick={() => switchMode("signin")} className="btn-primary btn-primary-hover">Back to sign in</button>
        </div>
        <div className="mt-8 text-left">
          <SupportBanner context="auth" message="Email not arriving?" whatsappMessage="Hello Foxwood Properties, I did not receive my account email." />
        </div>
      </div>
    );
  }

  return (
    <div className="container-page py-16 max-w-md mx-auto">
      <h1 className="text-3xl font-bold text-center">{mode === "signin" ? "Welcome back" : mode === "signup" ? "Create your account" : "Reset your password"}</h1>
      <p className="mt-2 text-center text-sm text-muted-foreground">
        {mode === "signin" ? "Choose how you want to sign in." : mode === "signup" ? "Choose the kind of account you want." : "Enter your email and we will send you a link to set a new password."}
      </p>

      {refCode && (
        <div className="mt-4 rounded-lg border border-primary/30 bg-primary-soft text-primary text-xs px-3 py-2 text-center">
          🎁 You were referred with code <span className="font-mono font-bold">{refCode}</span> — sign up to credit your friend.
        </div>
      )}

      {mode !== "forgot" && (
        <fieldset className="mt-6">
          <legend className="sr-only">{mode === "signup" ? "Account type" : "Sign in as"}</legend>
          <div className="grid grid-cols-2 gap-3">
            {ACCOUNT_TYPES.map((t) => (
              <label key={t.value}
                className={`cursor-pointer rounded-xl border-2 p-4 text-center transition-colors focus-within:ring-2 focus-within:ring-primary/40 ${accountType === t.value ? "border-primary bg-primary-soft" : "border-border bg-card hover:border-primary/50"}`}>
                <input type="radio" name="account-type" value={t.value} checked={accountType === t.value} onChange={() => chooseType(t.value)} className="sr-only" />
                <t.icon className="mx-auto h-6 w-6 text-primary" />
                <span className="mt-2 block text-sm font-bold">{t.label}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{t.hint}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {googleEnabled && mode !== "forgot" && (
        <>
      <button type="button" onClick={google} className="mt-6 w-full btn-ghost !py-3 flex items-center justify-center gap-2">
        <svg className="h-5 w-5" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.9 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34.4 5.9 29.5 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.2-.1-2.3-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.6 15.6 18.9 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34.4 5.9 29.5 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.4 0 10.3-2.1 14-5.5l-6.5-5.3C29.6 34.6 26.9 36 24 36c-5.2 0-9.6-3.1-11.3-7.4l-6.6 5.1C9.6 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.4-2.4 4.4-4.5 5.8l6.5 5.3C41.8 35.7 44 30.2 44 24c0-1.2-.1-2.3-.4-3.5z"/></svg>
        Continue with Google
      </button>

      <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
        <div className="h-px flex-1 bg-border" /> OR <div className="h-px flex-1 bg-border" />
      </div>
        </>
      )}

      <form onSubmit={submit} className="mt-6 space-y-3">
        {formError && (
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{formError}</p>
        )}
        {mode === "signup" && (
          <input value={fullName} onChange={(e) => setFullName(e.target.value)} required autoComplete="name" aria-label="Full name" placeholder="Full name"
            className="w-full rounded-lg border border-border bg-field px-4 py-3 text-sm" />
        )}
        {mode === "signup" && accountType === "agent" && (
          <input value={company} onChange={(e) => setCompany(e.target.value)} maxLength={120} autoComplete="organization" aria-label="Company name (optional)" placeholder="Company name (optional)"
            className="w-full rounded-lg border border-border bg-field px-4 py-3 text-sm" />
        )}
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" aria-label="Email" placeholder="Email"
          className="w-full rounded-lg border border-border bg-field px-4 py-3 text-sm" />
        {mode !== "forgot" && (
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} autoComplete={mode === "signup" ? "new-password" : "current-password"} aria-label="Password" placeholder="Password (min 6 chars)"
          className="w-full rounded-lg border border-border bg-field px-4 py-3 text-sm" />
        )}
        {mode === "signin" && (
          <div className="text-right">
            <button type="button" onClick={() => switchMode("forgot")} className="text-sm font-semibold text-primary hover:underline">Forgot password?</button>
          </div>
        )}
        <button disabled={loading} className="w-full btn-primary btn-primary-hover !py-3">
          {loading ? "Please wait..." : mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Send reset link"}
        </button>
      </form>

      <p className="mt-4 text-center text-sm text-muted-foreground">
        {mode === "signin" ? "New to Foxwood?" : mode === "signup" ? "Already have an account?" : "Remembered it?"}{" "}
        <button type="button" className="text-primary font-semibold" onClick={() => switchMode(mode === "signin" ? "signup" : "signin")}>
          {mode === "signin" ? "Create an account" : "Sign in"}
        </button>
      </p>
      <div className="mt-6">
        <SupportBanner
          context="auth"
          message={mode === "signin" ? "Trouble signing in?" : "Need help signing up?"}
          whatsappMessage={`Hello Foxwood Properties, I need help ${mode === "signin" ? "signing in" : "creating an account"}.`}
        />
      </div>
      <p className="mt-6 text-center text-xs text-muted-foreground">
        <Link to="/">← Back to home</Link>
      </p>
    </div>
  );
}
