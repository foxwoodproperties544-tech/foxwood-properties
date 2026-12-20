// Remembers the page someone wanted when they had to sign in first, so they land there afterwards.
// It survives the confirmation email opening in a new tab, and expires after two hours.
const KEY = "foxwood_next";

export function rememberNext(path: string) {
  try { localStorage.setItem(KEY, JSON.stringify({ path, at: Date.now() })); } catch { /* storage blocked */ }
}

/** The remembered page, once. Only pages of this site's own dashboard are accepted. */
export function takeNext(): string | null {
  try {
    const raw = localStorage.getItem(KEY);
    localStorage.removeItem(KEY);
    const { path, at } = JSON.parse(raw ?? "null") ?? {};
    if (typeof path !== "string" || Date.now() - at > 2 * 3600_000) return null;
    return /^\/(dashboard|admin|favorites|saved-)[\w\-/?=&.%]*$/.test(path) && !path.startsWith("//") ? path : null;
  } catch { return null; }
}
