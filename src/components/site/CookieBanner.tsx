import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Cookie, X } from "lucide-react";
import { cookieChoice, REOPEN_COOKIES, saveCookieChoice, startGoogleTag, type CookieChoice } from "@/lib/google-tag";

export function CookieBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (cookieChoice() === null) setVisible(true);
    startGoogleTag();
    const reopen = () => setVisible(true);
    window.addEventListener(REOPEN_COOKIES, reopen);
    return () => window.removeEventListener(REOPEN_COOKIES, reopen);
  }, []);

  const decide = (choice: CookieChoice) => {
    saveCookieChoice(choice);
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div className="fixed bottom-4 inset-x-4 md:inset-x-auto md:right-6 md:bottom-6 md:max-w-md z-50">
      <div className="rounded-2xl border border-border bg-card shadow-glow p-4 md:p-5">
        <div className="flex items-start gap-3">
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary-soft text-primary shrink-0">
            <Cookie className="h-4 w-4" />
          </div>
          <div className="flex-1 text-sm">
            <p className="font-semibold text-foreground">Cookies on Foxwood</p>
            <p className="mt-1 text-muted-foreground">
              We store what the site needs to work, such as your sign-in. May we also use Google Analytics to count visits and improve the site? No advertising cookies. Read our{" "}
              <Link to="/cookies" className="text-primary underline hover:no-underline">Cookie Policy</Link>.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button onClick={() => decide("all")} className="btn-primary btn-primary-hover !py-2 !px-4 text-xs">Accept</button>
              <button onClick={() => decide("essential")} className="btn-ghost !py-2 !px-4 text-xs">No thanks</button>
            </div>
          </div>
          <button aria-label="Close" onClick={() => decide("essential")} className="text-muted-foreground hover:text-foreground shrink-0">
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
