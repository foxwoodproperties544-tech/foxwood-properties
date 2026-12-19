import { useEffect, useState } from "react";

/**
 * True once Google sign-in is switched on in Supabase (Authentication > Sign In / Providers).
 * The button stays hidden until then, because it would only lead to an error page.
 */
export function useGoogleSignInEnabled(): boolean {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    const url = import.meta.env["VITE_SUPABASE_URL"];
    const key = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
    if (!url || !key) return;
    let active = true;
    fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } })
      .then((r) => (r.ok ? r.json() : null))
      .then((s) => { if (active) setEnabled(Boolean(s?.external?.google)); })
      .catch(() => { /* keep hidden; email sign-in still works */ });
    return () => { active = false; };
  }, []);
  return enabled;
}

/** Plain-language messages for the sign-in errors people are likely to meet. */
export function friendlyAuthError(err: unknown): string {
  const e = err as { code?: string; message?: string; name?: string } | null;
  switch (e?.code) {
    case "invalid_credentials":
      return "The email or password is not correct. If you have no account yet, create one below.";
    case "email_not_confirmed":
      return "Please confirm your email first. Open the link we sent you, then sign in.";
    case "user_already_exists":
    case "email_exists":
      return "This email already has an account. Sign in, or reset your password.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Too many tries for now. Please wait a while and try again.";
    case "email_address_not_authorized":
      return "We could not send an email to this address. Please contact us and we will help you.";
    case "weak_password":
      return "That password is too easy to guess. Please use a longer one.";
    case "same_password":
      return "Please choose a password that is different from your old one.";
  }
  if (e?.name === "AuthRetryableFetchError" || /failed to fetch/i.test(e?.message ?? "")) {
    return "We could not connect. Check your internet and try again.";
  }
  return e?.message || "Something went wrong. Please try again.";
}
