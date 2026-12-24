import { Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { BellRing, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { isInstalledApp, pushState, refreshPush, turnOffPush, turnOnPush, type PushState } from "@/lib/push";

const LATER_KEY = "fw-push-later";
const LATER_DAYS = 14;
const askedLately = () => {
  try { return Date.now() - Number(localStorage.getItem(LATER_KEY) ?? 0) < LATER_DAYS * 86400_000; } catch { return false; }
};
const CHANGED = "fw-push-changed";

function usePush() {
  const { user } = useAuth();
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const check = useCallback(() => { void pushState().then(setState, () => setState("unsupported")); }, []);
  useEffect(() => {
    check();
    window.addEventListener(CHANGED, check);
    return () => window.removeEventListener(CHANGED, check);
  }, [check, user?.id]);

  async function run(job: () => Promise<unknown>) {
    setBusy(true);
    try { await job(); } catch (e: any) { toast.error(e?.message ?? "That did not work. Please try again."); }
    finally { setBusy(false); window.dispatchEvent(new Event(CHANGED)); }
  }
  const turnOn = () => run(async () => {
    const now = await turnOnPush();
    if (now === "on") toast.success("Notifications are on for this device");
    else if (now === "blocked") toast.error("Notifications are blocked in your browser for this website.");
  });
  const turnOff = () => run(async () => { await turnOffPush(); toast.success("Notifications are off for this device"); });
  const test = () => run(async () => {
    const { error } = await supabase.rpc("send_test_notification");
    if (error) throw new Error(error.message);
    toast.success("Test sent. It should arrive in a few seconds.");
  });
  return { user, state, busy, turnOn, turnOff, test };
}

/** Lives on every page: keeps the device linked, refreshes the bell, and asks inside the installed app. */
export function PushKeeper() {
  const { user } = useAuth();
  const qc = useQueryClient();
  useEffect(() => { if (user?.id) void refreshPush().then(() => window.dispatchEvent(new Event(CHANGED))); }, [user?.id]);
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type !== "fw-notification") return;
      for (const key of ["notif-unread", "notifications-recent", "account-stats"]) void qc.invalidateQueries({ queryKey: [key] });
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [qc]);
  const [app, setApp] = useState(false);
  useEffect(() => setApp(isInstalledApp()), []);
  if (!app || !user) return null;
  return <div className="fixed inset-x-3 bottom-20 z-40 mx-auto max-w-md md:bottom-4"><PushInvite floating /></div>;
}

/** Offers notifications once; "Not now" hides it for two weeks. */
export function PushInvite({ floating = false }: { floating?: boolean }) {
  const { user, state, busy, turnOn } = usePush();
  const [later, setLater] = useState(true);
  useEffect(() => setLater(askedLately()), []);
  if (!user || later || (state !== "off" && state !== "install-first")) return null;
  const hide = () => { try { localStorage.setItem(LATER_KEY, String(Date.now())); } catch { /* hidden for now */ } setLater(true); };
  return (
    <div role="region" aria-label="Turn on notifications"
      className={`relative flex flex-wrap items-center gap-3 rounded-2xl border border-primary/25 bg-primary-soft p-4 pr-10 ${floating ? "shadow-2xl" : "mb-5"}`}>
      <BellRing className="h-6 w-6 shrink-0 text-primary" />
      <div className="min-w-0 flex-1 basis-52 text-sm">
        <p className="font-semibold">Get alerts on this device</p>
        <p className="text-muted-foreground">
          {state === "install-first" ? "On iPhone and iPad, first add Foxwood to your home screen, then open it from there." : "Know at once about messages, enquiries, viewings, payments and approvals."}
        </p>
      </div>
      {state === "install-first"
        ? <Link to="/get-app" className="btn-primary btn-primary-hover text-sm">Show me how</Link>
        : <button type="button" onClick={turnOn} disabled={busy} className="btn-primary btn-primary-hover inline-flex items-center gap-2 text-sm">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Turn on
          </button>}
      <button type="button" onClick={hide} aria-label="Not now" className="absolute right-2 top-2 rounded-md p-1.5 text-muted-foreground hover:bg-background"><X className="h-4 w-4" /></button>
    </div>
  );
}

const EXPLAIN: Record<PushState, string> = {
  on: "This device gets an alert for everything that needs you.",
  off: "Turn them on to get alerts even when the website is closed.",
  blocked: "Your browser is blocking them. Open the browser's settings for this website, set Notifications to Allow, then come back here.",
  "install-first": "On iPhone and iPad, first add Foxwood to your home screen, then open it from there and turn them on.",
  unsupported: "This browser cannot show notifications. Use Chrome, Edge, Firefox or Safari, not a private window.",
};

/** The switch on the account page. */
export function PushSettings() {
  const { state, busy, turnOn, turnOff, test } = usePush();
  if (!state) return null;
  return (
    <div className="mb-5 rounded-xl border border-border bg-muted/40 p-4">
      <p className="text-sm font-semibold">Alerts on this device: {state === "on" ? "On" : "Off"}</p>
      <p className="mt-1 text-xs text-muted-foreground">{EXPLAIN[state]}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {state === "off" && <button type="button" onClick={turnOn} disabled={busy} className="btn-primary btn-primary-hover text-sm">Turn on</button>}
        {state === "install-first" && <Link to="/get-app" className="btn-primary btn-primary-hover text-sm">Show me how</Link>}
        {state === "on" && (
          <>
            <button type="button" onClick={test} disabled={busy} className="btn-ghost text-sm">Send me a test</button>
            <button type="button" onClick={turnOff} disabled={busy} className="btn-ghost text-sm">Turn off</button>
          </>
        )}
      </div>
    </div>
  );
}
