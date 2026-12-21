import { useEffect } from "react";

/** True when the browser still runs an older version of the site and asks for a file that a newer update replaced. */
export function isStaleVersionError(error: unknown) {
  const msg = String((error as any)?.message ?? error ?? "");
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported|ChunkLoadError|Loading chunk|Failed to fetch module/i.test(msg);
}

/**
 * Shown when a page fails to load. After each update of the site, a tab that was already open can ask for old files:
 * then the page reloads once by itself to pick up the new version.
 */
export function PageError({ error }: { error?: unknown }) {
  const stale = isStaleVersionError(error);
  useEffect(() => {
    if (error) console.error(error);
    if (!stale || typeof window === "undefined") return;
    const key = "fw-reloaded-for-update";
    try {
      if (sessionStorage.getItem(key) === location.pathname) return; // reloaded once already: show the message instead
      sessionStorage.setItem(key, location.pathname);
    } catch { /* storage blocked: reload anyway */ }
    location.reload();
  }, [error, stale]);

  return (
    <div className="container-page flex min-h-[60vh] items-center justify-center py-20">
      <div className="max-w-md text-center">
        <h1 className="text-2xl font-bold">{stale ? "Updating to the latest version…" : "This page didn't load"}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {stale ? "The website was updated while this page was open." : "Please reload the page. If it keeps happening, tell us on WhatsApp."}
        </p>
        {!stale && error != null && (
          <p className="mt-3 text-xs text-muted-foreground break-words">Details for support: {String((error as any)?.message ?? error).slice(0, 160)}</p>
        )}
        <div className="mt-6 flex justify-center gap-2">
          <button type="button" onClick={() => location.reload()} className="btn-primary btn-primary-hover">Reload page</button>
          <a href="/" className="btn-ghost">Go home</a>
        </div>
      </div>
    </div>
  );
}
