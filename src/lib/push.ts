import { supabase } from "@/integrations/supabase/client";

/** Notifications on this phone or computer. */
export type PushState =
  | "unsupported"   // this browser cannot show them
  | "install-first" // iPhone and iPad: only from the app on the home screen
  | "blocked"       // the person said no in the browser
  | "off"
  | "on";

const OFF_KEY = "fw-push-off";
const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private window */ } },
};

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const isInstalledApp = () =>
  !!window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

export function deviceName(ua = navigator.userAgent): string {
  const os = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android phone" : /Windows/.test(ua) ? "Windows computer" : /Mac OS/.test(ua) ? "Mac" : "Computer";
  const app = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /OPR\//.test(ua) ? "Opera" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "browser";
  return `${os}, ${app}`;
}

const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

export async function pushState(): Promise<PushState> {
  if (!supported()) return isIos() && !isInstalledApp() ? "install-first" : "unsupported";
  if (Notification.permission === "denied") return "blocked";
  if (Notification.permission !== "granted" || store.get(OFF_KEY)) return "off";
  const reg = await navigator.serviceWorker.getRegistration("/");
  return (await reg?.pushManager.getSubscription()) ? "on" : "off";
}

export function keyBytes(key: string): Uint8Array<ArrayBuffer> {
  const raw = atob(key.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(key.length / 4) * 4, "="));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

const sameKey = (a: ArrayBuffer | null | undefined, b: Uint8Array) => {
  if (!a) return false;
  const x = new Uint8Array(a);
  return x.length === b.length && x.every((v, i) => v === b[i]);
};

async function connect(): Promise<void> {
  const { data: key, error } = await supabase.rpc("push_public_key");
  if (error || !key) throw new Error("Notifications are not ready yet. Please try again in a few minutes.");
  const applicationServerKey = keyBytes(key);
  await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub.options.applicationServerKey, applicationServerKey)) { await sub.unsubscribe(); sub = null; }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey }).catch(() => {
    throw new Error("Your browser did not allow it. Use a normal window, not a private one, check your internet, and try again.");
  });
  const j = sub.toJSON();
  const { error: saveError } = await supabase.rpc("save_push_subscription", {
    _endpoint: sub.endpoint, _p256dh: j.keys?.p256dh ?? "", _auth: j.keys?.auth ?? "", _device: deviceName(),
  });
  if (saveError) throw new Error(saveError.message);
}

/** Call from a button press: browsers only show the question then. */
export async function turnOnPush(): Promise<PushState> {
  if (!supported()) return pushState();
  const answer = await Notification.requestPermission();
  if (answer !== "granted") return answer === "denied" ? "blocked" : "off";
  store.set(OFF_KEY, null);
  await connect();
  return "on";
}

export async function turnOffPush(): Promise<void> {
  store.set(OFF_KEY, "1");
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await supabase.rpc("remove_push_subscription", { _endpoint: sub.endpoint });
  await sub.unsubscribe();
}

/** Each time the app opens signed in: keeps this device linked to the right person. Never asks anything. */
export async function refreshPush(): Promise<void> {
  try {
    if (!supported() || Notification.permission !== "granted" || store.get(OFF_KEY)) return;
    await connect();
  } catch { /* tried again next time */ }
}

/** Before signing out, so the next person on this device does not get these alerts. Never delays signing out for long. */
export async function unlinkPush(): Promise<void> {
  try {
    if (!supported()) return;
    const work = (async () => {
      const sub = await (await navigator.serviceWorker.getRegistration("/"))?.pushManager.getSubscription();
      if (sub) await supabase.rpc("remove_push_subscription", { _endpoint: sub.endpoint });
      await (navigator as { clearAppBadge?: () => Promise<void> }).clearAppBadge?.();
    })();
    await Promise.race([work, new Promise((done) => setTimeout(done, 2500))]);
  } catch { /* signing out matters more */ }
}
