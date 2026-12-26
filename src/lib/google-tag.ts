/** Google's tag for foxwoodproperties.co.ke. It loads only after a visitor says yes, and never on test copies of the site. */
export const GOOGLE_TAG_ID = "GTM-NLF4GBVP";
const KEY = "foxwood_cookie_choice";
const HOSTS = ["www.foxwoodproperties.co.ke", "foxwoodproperties.co.ke"];

export type CookieChoice = "all" | "essential";

export function cookieChoice(): CookieChoice | null {
  try {
    const v = window.localStorage.getItem(KEY);
    return v === "all" || v === "essential" ? v : null;
  } catch { return "essential"; }
}

let loaded = false;

/* eslint-disable prefer-rest-params */
function gtag(..._args: unknown[]) {
  const w = window as unknown as { dataLayer?: unknown[] };
  (w.dataLayer ??= []).push(arguments); // Google reads the arguments object itself, not an array.
}

export function startGoogleTag() {
  if (loaded || cookieChoice() !== "all" || !HOSTS.includes(window.location.hostname)) return;
  if (/^\/admin(\/|$)/.test(window.location.pathname)) return; // Staff work is not a website visit.
  loaded = true;
  const ads = { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" };
  // Visitor counts only. Advertising stays off, which is what the cookie notice promises.
  gtag("consent", "default", { ...ads, analytics_storage: "granted" });
  gtag("js", new Date());
  const s = document.createElement("script");
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtm.js?id=${GOOGLE_TAG_ID}`;
  document.head.appendChild(s);
}

export function saveCookieChoice(choice: CookieChoice) {
  try { window.localStorage.setItem(KEY, choice); } catch { /* storage is off: nothing is loaded */ }
  if (choice === "all") {
    if (loaded) gtag("consent", "update", { analytics_storage: "granted" });
    return startGoogleTag();
  }
  if (loaded) gtag("consent", "update", { analytics_storage: "denied" });
  // Remove the counting cookies that were already set.
  for (const name of document.cookie.split(";").map((c) => c.split("=")[0].trim()).filter((n) => /^_ga/.test(n))) {
    for (const domain of ["", "; domain=.foxwoodproperties.co.ke"]) document.cookie = `${name}=; path=/; max-age=0${domain}`;
  }
}

/** Opens the cookie notice again, from the Cookie Policy page. */
export const REOPEN_COOKIES = "foxwood:cookies";
