import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { Logo } from "./Logo";
import { useEffect, useRef, useState } from "react";
import { useMenuKeyboard } from "@/hooks/use-menu-keyboard";
import { Menu, X, Phone, User as UserIcon, LogOut, LayoutDashboard, Heart, PlusCircle, ShieldCheck, Inbox, Bell, Users as UsersIcon, TrendingUp, CalendarClock, ChevronDown, Bookmark, Home, Megaphone, PenSquare, Building2, FileText, Sparkles, Search, Languages, Info } from "lucide-react";
import { SearchCommand } from "./SearchCommand";
import { useAuth } from "@/hooks/use-auth";
import { useRoles } from "@/hooks/use-role";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useLanguage } from "./LanguageProvider";

const nav = [
  { to: "/properties", label: "Buy", search: { category: "For Sale" } as const },
  { to: "/properties", label: "Rent", search: { category: "For Rent" } as const },
  { to: "/properties", label: "Lease", search: { category: "For Lease" } as const },
  { to: "/properties", label: "Airbnbs", search: { type: "Airbnbs" } as const },
  { to: "/properties", label: "Hotels", search: { type: "Hotels" } as const },
];

const requestsItems = [
  { to: "/property-requests", label: "Browse Requests", icon: Search, desc: "See what buyers and tenants are looking for", auth: false },
  { to: "/dashboard/requests/new", label: "Submit a Request", icon: PlusCircle, desc: "Tell agents exactly what you need", auth: false },
  { to: "/dashboard/requests", label: "My Requests", icon: Inbox, desc: "Manage the requests you posted", auth: true },
  { to: "/saved-requests", label: "Saved Requests", icon: Bookmark, desc: "Requests you bookmarked to respond later", auth: true },
] as const;

const agentsItems = [
  { to: "/agents", label: "Our Agents", icon: UsersIcon, desc: "Meet verified agents and developers on Foxwood" },
  { to: "/agents/become", label: "Become an Agent", icon: Sparkles, desc: "See subscription plans and join Foxwood" },
] as const;

const moreItems = [
  { to: "/about-us", label: "About Us", icon: Info, desc: "Learn more about Foxwood Properties" },
  { to: "/directory", label: "Services Directory", icon: Building2, desc: "Surveyors, valuers, agencies and property lawyers" },
  { to: "/market-reports", label: "Market Reports", icon: TrendingUp, desc: "Median prices and trends across Kenya" },

  { to: "/listing-packages", label: "Listing Packages", icon: Home, desc: "Post a property with the right visibility" },
  { to: "/advertising-packages", label: "Advertising Packages", icon: Megaphone, desc: "Homepage, sidebar, search & blog banners" },
  { to: "/blog-submission-packages", label: "Blog Submission Packages", icon: PenSquare, desc: "Publish articles to Kenya's property audience" },
  { to: "/agent-developer-subscriptions", label: "Agent & Developer Subscriptions", icon: Building2, desc: "Grow your agency with monthly plans" },
] as const;



export function Header() {
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [agentsOpen, setAgentsOpen] = useState(false);
  const [mobileAgentsOpen, setMobileAgentsOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const moreHoverTsRef = useRef<number>(0);
  const agentsRef = useRef<HTMLDivElement>(null);
  const agentsMenuRef = useRef<HTMLDivElement>(null);
  const agentsButtonRef = useRef<HTMLButtonElement>(null);
  const [requestsOpen, setRequestsOpen] = useState(false);
  const [mobileRequestsOpen, setMobileRequestsOpen] = useState(false);
  const requestsRef = useRef<HTMLDivElement>(null);
  const requestsMenuRef = useRef<HTMLDivElement>(null);
  const requestsButtonRef = useRef<HTMLButtonElement>(null);


  const { user } = useAuth();
  const { isAdmin } = useRoles();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { t } = useLanguage();
  const navLabel = (label: string) => {
    const map: Record<string, any> = {
      "Buy": "nav_buy", "Rent": "nav_rent", "Lease": "nav_lease", "Airbnbs": "nav_airbnbs",
      "Blog": "nav_blog", "About Us": "nav_about", "Contact Us": "nav_contact",
    };
    return map[label] ? t(map[label]) : label;
  };
  const moreActive = moreItems.some((m) => pathname === m.to);
  const agentsActive = agentsItems.some((m) => pathname === m.to);
  const visibleRequestsItems = requestsItems.filter((m) => !m.auth || !!user);
  const requestsActive = pathname.startsWith("/property-requests") || pathname.startsWith("/dashboard/requests") || pathname === "/saved-requests";

  useMenuKeyboard({
    isOpen: moreOpen,
    setIsOpen: setMoreOpen,
    menuRef: moreMenuRef,
    triggerRef: moreButtonRef,
  });

  useMenuKeyboard({
    isOpen: requestsOpen,
    setIsOpen: setRequestsOpen,
    menuRef: requestsMenuRef,
    triggerRef: requestsButtonRef,
  });

  useMenuKeyboard({
    isOpen: agentsOpen,
    setIsOpen: setAgentsOpen,
    menuRef: agentsMenuRef,
    triggerRef: agentsButtonRef,
  });


  useEffect(() => {
    if (!requestsOpen) return;
    const onClick = (e: MouseEvent) => {
      if (requestsRef.current && !requestsRef.current.contains(e.target as Node)) setRequestsOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setRequestsOpen(false); };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [requestsOpen]);



  // Close on outside click / Esc
  useEffect(() => {
    if (!moreOpen) return;
    const onClick = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) setMoreOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMoreOpen(false); };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [moreOpen]);

  useEffect(() => {
    if (!agentsOpen) return;
    const onClick = (e: MouseEvent) => {
      if (agentsRef.current && !agentsRef.current.contains(e.target as Node)) setAgentsOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setAgentsOpen(false); };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [agentsOpen]);

  // Global Ctrl/Cmd+K to open search palette
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    toast.success("Signed out");
    navigate({ to: "/auth", replace: true });
  }

  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/75">
      <div className="container-page flex h-16 items-center justify-between gap-3">
        <Link
          to="/"
          onClick={() => setOpen(false)}
          className="shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          aria-label="Foxwood Properties — go to homepage"
        ><Logo /></Link>
        <nav className="hidden xl:flex items-center gap-0.5 whitespace-nowrap" aria-label="Primary" data-testid="primary-nav">
          {nav.map((n, i) => (
            <Link key={i} to={n.to as any} search={(n as any).search}
              data-nav-item={n.label}
              className="rounded-full px-2 py-2 text-sm font-medium text-foreground/75 hover:bg-secondary hover:text-secondary-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              activeOptions={{ exact: false, includeSearch: !!(n as any).search }}
              activeProps={{ className: "bg-primary text-primary-foreground font-semibold ring-1 ring-primary/40", "aria-current": "page" }}
            >{navLabel(n.label)}</Link>
          ))}

          {/* Property Requests dropdown */}
          <div
            ref={requestsRef}
            className="relative"
            onMouseEnter={() => setRequestsOpen(true)}
            onMouseLeave={(e) => { if (!e.currentTarget.contains(document.activeElement)) setRequestsOpen(false); }}
          >
            <button
              ref={requestsButtonRef}
              id="requests-button"
              data-nav-item="Property Requests"
              aria-current={requestsActive ? "page" : undefined}

              type="button"
              aria-haspopup="menu"
              aria-expanded={requestsOpen}
              aria-controls={requestsOpen ? "requests-menu" : undefined}
              onClick={() => setRequestsOpen((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-full px-2 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${requestsActive || requestsOpen ? "bg-primary text-primary-foreground" : "text-foreground/75 hover:bg-secondary hover:text-secondary-foreground"}`}
            >
              Property Requests <ChevronDown className={`h-3.5 w-3.5 transition-transform ${requestsOpen ? "rotate-180" : ""}`} />
            </button>
            {requestsOpen && (
              <div
                id="requests-menu"
                ref={requestsMenuRef}
                role="menu"
                aria-labelledby="requests-button"
                className="absolute right-0 top-full pt-2 w-[22rem]"
              >

                <div className="rounded-2xl border border-border bg-card shadow-glow p-2">
                  {visibleRequestsItems.map((m) => {
                    const Icon = m.icon;
                    const active = pathname === m.to;
                    return (
                      <Link
                        key={m.to}
                        to={m.to}
                        role="menuitem"
                        aria-current={active ? "page" : undefined}
                        onClick={() => setRequestsOpen(false)}
                        className={`flex items-start gap-3 rounded-xl p-3 text-sm hover:bg-secondary hover:text-secondary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${active ? "bg-primary text-primary-foreground" : ""}`}
                      >
                        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${active ? "bg-primary-foreground/20 text-primary-foreground" : "bg-primary-soft text-primary"}`}>
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0">
                          <span className={`block font-semibold ${active ? "text-primary-foreground" : ""}`}>{m.label}</span>
                          <span className={`block text-xs ${active ? "text-primary-foreground/80" : "text-muted-foreground"}`}>{m.desc}</span>
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
          {/* Agents dropdown */}

          <div
            ref={agentsRef}
            className="relative"
            onMouseEnter={() => setAgentsOpen(true)}
            onMouseLeave={(e) => { if (!e.currentTarget.contains(document.activeElement)) setAgentsOpen(false); }}
          >
            <button
              ref={agentsButtonRef}
              id="agents-button"
              data-nav-item="Agents"
              aria-current={agentsActive ? "page" : undefined}

              type="button"
              aria-haspopup="menu"
              aria-expanded={agentsOpen}
              aria-controls={agentsOpen ? "agents-menu" : undefined}
              onClick={() => setAgentsOpen((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-full px-2 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${agentsActive || agentsOpen ? "bg-primary text-primary-foreground" : "text-foreground/75 hover:bg-secondary hover:text-secondary-foreground"}`}
            >
              Agents <ChevronDown className={`h-3.5 w-3.5 transition-transform ${agentsOpen ? "rotate-180" : ""}`} />
            </button>
            {agentsOpen && (
              <div
                id="agents-menu"
                ref={agentsMenuRef}
                role="menu"
                aria-labelledby="agents-button"
                className="absolute right-0 top-full pt-2 w-[22rem]"
              >

                <div className="rounded-2xl border border-border bg-card shadow-glow p-2">
                  {agentsItems.map((m) => {
                    const Icon = m.icon;
                    const active = pathname === m.to;
                    return (
                      <Link
                        key={m.to}
                        to={m.to}
                        role="menuitem"
                        aria-current={active ? "page" : undefined}
                        onClick={() => setAgentsOpen(false)}
                        className={`flex items-start gap-3 rounded-xl p-3 text-sm hover:bg-secondary hover:text-secondary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${active ? "bg-primary text-primary-foreground" : ""}`}
                      >
                        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${active ? "bg-primary-foreground/20 text-primary-foreground" : "bg-primary-soft text-primary"}`}>
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0">
                          <span className={`block font-semibold ${active ? "text-primary-foreground" : ""}`}>{m.label}</span>
                          <span className={`block text-xs ${active ? "text-primary-foreground/80" : "text-muted-foreground"}`}>{m.desc}</span>
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
          {/* More dropdown */}
          <div
            ref={moreRef}
            className="relative"
            onMouseEnter={() => {
              moreHoverTsRef.current = Date.now();
              setMoreOpen(true);
            }}
            onMouseLeave={(e) => { if (!e.currentTarget.contains(document.activeElement)) setMoreOpen(false); }}
          >
            <button
              ref={moreButtonRef}
              id="more-button"
              data-nav-item="More"
              aria-current={moreActive ? "page" : undefined}

              type="button"
              aria-haspopup="menu"
              aria-expanded={moreOpen}
              aria-controls={moreOpen ? "more-menu" : undefined}
              onClick={() =>
                setMoreOpen((current) => {
                  // If the menu just opened via hover (e.g. a click event that followed
                  // mouseEnter), keep it open instead of immediately toggling it closed.
                  const openedByHover =
                    current && Date.now() - moreHoverTsRef.current < 150;
                  return openedByHover ? true : !current;
                })
              }
              className={`inline-flex items-center gap-1 rounded-full px-2 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${moreActive || moreOpen ? "bg-primary text-primary-foreground" : "text-foreground/75 hover:bg-secondary hover:text-secondary-foreground"}`}
            >
              More <ChevronDown className={`h-3.5 w-3.5 transition-transform ${moreOpen ? "rotate-180" : ""}`} />
            </button>
            {moreOpen && (
              <div
                id="more-menu"
                ref={moreMenuRef}
                role="menu"
                aria-labelledby="more-button"
                className="absolute right-0 top-full pt-2 w-[22rem]"
              >
                <div className="rounded-2xl border border-border bg-card shadow-glow p-2">
                  {moreItems.map((m) => {
                    const Icon = m.icon;
                    const active = pathname === m.to;
                    return (
                      <Link
                        key={m.to}
                        to={m.to}
                        role="menuitem"
                        aria-current={active ? "page" : undefined}
                        onClick={() => setMoreOpen(false)}
                        className={`flex items-start gap-3 rounded-xl p-3 text-sm hover:bg-secondary hover:text-secondary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${active ? "bg-primary text-primary-foreground" : ""}`}
                      >
                        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${active ? "bg-primary-foreground/20 text-primary-foreground" : "bg-primary-soft text-primary"}`}>
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0">
                          <span className={`block font-semibold ${active ? "text-primary-foreground" : ""}`}>{m.label}</span>
                          <span className={`block text-xs ${active ? "text-primary-foreground/80" : "text-muted-foreground"}`}>{m.desc}</span>
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
          <Link to="/contact" data-nav-item="Contact Us" activeProps={{ className: "bg-primary text-primary-foreground font-semibold ring-1 ring-primary/40", "aria-current": "page" }} className="rounded-full px-2 py-2 text-sm font-medium text-foreground/75 hover:bg-secondary hover:text-secondary-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">{navLabel("Contact Us")}</Link>

        </nav>
        <div className="hidden md:flex shrink-0 items-center gap-1.5 whitespace-nowrap max-xl:ml-auto">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Search properties, locations, categories (Ctrl+K)"
            title="Search (Ctrl+K)"
            className="grid h-10 w-10 place-items-center rounded-full border border-border text-foreground/75 hover:bg-secondary hover:text-secondary-foreground transition-colors"
          >
            <Search className="h-4 w-4" />
          </button>
          <LanguageToggle />
          <a href="tel:+254759556026" onClick={() => { void import("@/lib/support").then(m => m.trackSupportClick("call", "generic")); }} aria-label="Call Foxwood Properties on +254 759 556 026" title="+254 759 556 026" className="grid h-10 w-10 place-items-center rounded-full border border-border text-foreground/75 hover:bg-secondary hover:text-secondary-foreground transition-colors"><Phone className="h-4 w-4" /></a>
          {user ? (
            <div className="relative">
              <button onClick={() => setMenu(!menu)} className="grid h-10 w-10 place-items-center rounded-full bg-primary text-primary-foreground font-semibold text-sm">
                {(user.email ?? "?").slice(0, 1).toUpperCase()}
              </button>
              {menu && (
                <div onMouseLeave={() => setMenu(false)} className="absolute right-0 mt-2 w-56 rounded-xl border border-border bg-card shadow-glow p-1.5 text-sm">
                  <div className="px-3 py-2 text-xs text-muted-foreground truncate">{user.email}</div>
                  <Link to="/dashboard" onClick={() => setMenu(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-secondary hover:text-secondary-foreground"><LayoutDashboard className="h-4 w-4" /> My listings</Link>
                  <Link to="/dashboard/requests" onClick={() => setMenu(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-secondary hover:text-secondary-foreground"><Inbox className="h-4 w-4" /> My property requests</Link>
                  <Link to="/dashboard/new" onClick={() => setMenu(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-secondary hover:text-secondary-foreground"><PlusCircle className="h-4 w-4" /> Post listing</Link>
                  <Link to="/dashboard/blog/new" onClick={() => setMenu(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-secondary hover:text-secondary-foreground"><PenSquare className="h-4 w-4" /> Write a blog</Link>
                  <Link to="/dashboard/blog" onClick={() => setMenu(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-secondary hover:text-secondary-foreground"><FileText className="h-4 w-4" /> My blog posts</Link>
                  <Link to="/dashboard/inquiries" onClick={() => setMenu(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-secondary hover:text-secondary-foreground"><Inbox className="h-4 w-4" /> Inquiries</Link>
                  <Link to="/dashboard/appointments" onClick={() => setMenu(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-secondary hover:text-secondary-foreground"><CalendarClock className="h-4 w-4" /> Appointments</Link>
                  <Link to="/dashboard/my-appointments" onClick={() => setMenu(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-secondary hover:text-secondary-foreground"><CalendarClock className="h-4 w-4" /> My viewings</Link>
                  <Link to="/dashboard/leads" onClick={() => setMenu(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-secondary hover:text-secondary-foreground"><UsersIcon className="h-4 w-4" /> Leads (CRM)</Link>
                  <Link to="/dashboard/crm" onClick={() => setMenu(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-secondary hover:text-secondary-foreground"><TrendingUp className="h-4 w-4" /> CRM Insights</Link>
                  <Link to="/favorites" onClick={() => setMenu(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-secondary hover:text-secondary-foreground"><Heart className="h-4 w-4" /> Favorites</Link>
                  <Link to="/saved-searches" onClick={() => setMenu(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-secondary hover:text-secondary-foreground"><Bell className="h-4 w-4" /> Saved searches</Link>
                  {isAdmin && <Link to="/admin" onClick={() => setMenu(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-secondary hover:text-secondary-foreground text-primary"><ShieldCheck className="h-4 w-4" /> Admin</Link>}
                  <button onClick={signOut} className="w-full flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-secondary hover:text-secondary-foreground text-left"><LogOut className="h-4 w-4" /> Sign out</button>
                </div>
              )}
            </div>
          ) : (
            <Link to="/auth" className="btn-ghost !py-2 !px-4 text-sm"><UserIcon className="h-4 w-4" /> Sign in</Link>
          )}
          <Link to={user ? "/dashboard/new" : "/auth"} className="btn-primary btn-primary-hover !py-2 !px-5 text-sm">List Property</Link>
        </div>
        <div className="xl:hidden flex items-center gap-1">
          <button onClick={() => setSearchOpen(true)} className="grid md:hidden h-10 w-10 place-items-center rounded-full border border-border" aria-label="Search">
            <Search className="h-4 w-4" />
          </button>
          <button onClick={() => setOpen(!open)} className="grid h-10 w-10 place-items-center rounded-full border border-border" aria-label="Toggle menu">
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>
      {open && (
        <div className="xl:hidden border-t border-border bg-background">
          <nav className="container-page flex flex-col py-3" aria-label="Mobile primary" data-testid="mobile-nav">
            {/* Order must mirror the desktop primary nav; Blog is linked from the footer. */}
            {nav.map((n, i) => (
              <Link key={i} to={n.to as any} search={(n as any).search} onClick={() => setOpen(false)}
                data-mobile-nav-item={n.label}
                activeOptions={{ exact: false, includeSearch: !!(n as any).search }}
                activeProps={{ className: "bg-primary text-primary-foreground font-semibold", "aria-current": "page" }}
                className="rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-secondary hover:text-secondary-foreground">{navLabel(n.label)}</Link>
            ))}
            {/* Mobile Property Requests accordion */}
            <button
              type="button"
              id="mobile-requests-button"
              data-mobile-nav-item="Property Requests"
              aria-expanded={mobileRequestsOpen}
              aria-controls="mobile-requests-panel"
              aria-current={requestsActive ? "page" : undefined}
              onClick={() => setMobileRequestsOpen((v) => !v)}
              className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-secondary hover:text-secondary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${requestsActive ? "bg-primary text-primary-foreground font-semibold" : ""}`}
            >
              <span>Property Requests</span>
              <ChevronDown className={`h-4 w-4 transition-transform ${mobileRequestsOpen ? "rotate-180" : ""}`} />
            </button>
            {mobileRequestsOpen && (
              <div id="mobile-requests-panel" aria-labelledby="mobile-requests-button" className="pl-3 border-l border-border ml-3 my-1 flex flex-col">
                {visibleRequestsItems.map((m) => (
                  <Link key={m.to} to={m.to} onClick={() => { setOpen(false); setMobileRequestsOpen(false); }}
                    className="rounded-lg px-3 py-2 text-sm hover:bg-secondary hover:text-secondary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                    activeProps={{ className: "bg-primary text-primary-foreground font-semibold", "aria-current": "page" }}>
                    {m.label}
                  </Link>
                ))}
              </div>
            )}
            {/* Mobile Agents accordion */}
            <button
              type="button"
              id="mobile-agents-button"
              data-mobile-nav-item="Agents"
              aria-expanded={mobileAgentsOpen}
              aria-controls="mobile-agents-panel"
              aria-current={agentsActive ? "page" : undefined}
              onClick={() => setMobileAgentsOpen((v) => !v)}
              className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-secondary hover:text-secondary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${agentsActive ? "bg-primary text-primary-foreground font-semibold" : ""}`}
            >
              <span>Agents</span>
              <ChevronDown className={`h-4 w-4 transition-transform ${mobileAgentsOpen ? "rotate-180" : ""}`} />
            </button>
            {mobileAgentsOpen && (
              <div id="mobile-agents-panel" aria-labelledby="mobile-agents-button" className="pl-3 border-l border-border ml-3 my-1 flex flex-col">
                {agentsItems.map((m) => {
                  const active = pathname === m.to;
                  return (
                    <Link
                      key={m.to}
                      to={m.to}
                      onClick={() => { setOpen(false); setMobileAgentsOpen(false); }}
                      aria-current={active ? "page" : undefined}
                      className={`rounded-lg px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${active ? "bg-primary text-primary-foreground font-semibold" : "hover:bg-secondary hover:text-secondary-foreground"}`}
                    >
                      {m.label}
                    </Link>
                  );
                })}
              </div>
            )}
            {/* Mobile More accordion */}
            <button
              type="button"
              id="mobile-more-button"
              data-mobile-nav-item="More"
              aria-expanded={mobileMoreOpen}
              aria-controls="mobile-more-panel"
              aria-current={moreActive ? "page" : undefined}
              onClick={() => setMobileMoreOpen((v) => !v)}
              className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-secondary hover:text-secondary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${moreActive ? "bg-primary text-primary-foreground font-semibold" : ""}`}
            >
              <span>More</span>
              <ChevronDown className={`h-4 w-4 transition-transform ${mobileMoreOpen ? "rotate-180" : ""}`} />
            </button>
            {mobileMoreOpen && (
              <div id="mobile-more-panel" aria-labelledby="mobile-more-button" className="pl-3 border-l border-border ml-3 my-1 flex flex-col">
                {moreItems.map((m) => (
                  <Link key={m.to} to={m.to} onClick={() => { setOpen(false); setMobileMoreOpen(false); }}
                    className="rounded-lg px-3 py-2 text-sm hover:bg-secondary hover:text-secondary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                    activeProps={{ className: "bg-primary text-primary-foreground font-semibold", "aria-current": "page" }}>
                    {m.label}
                  </Link>
                ))}
              </div>
            )}
            <Link to="/contact" onClick={() => setOpen(false)} data-mobile-nav-item="Contact Us" activeProps={{ className: "bg-primary text-primary-foreground font-semibold", "aria-current": "page" }} className="rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-secondary hover:text-secondary-foreground">{navLabel("Contact Us")}</Link>

            {user ? (
              <>
                <Link to="/dashboard" onClick={() => setOpen(false)} className="rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-secondary hover:text-secondary-foreground">My listings</Link>
                <Link to="/dashboard/blog/new" onClick={() => setOpen(false)} className="rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-secondary hover:text-secondary-foreground">Write a blog</Link>
                <Link to="/dashboard/blog" onClick={() => setOpen(false)} className="rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-secondary hover:text-secondary-foreground">My blog posts</Link>
                <Link to="/favorites" onClick={() => setOpen(false)} className="rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-secondary hover:text-secondary-foreground">Favorites</Link>
                {isAdmin && <Link to="/admin" onClick={() => setOpen(false)} className="rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-secondary hover:text-secondary-foreground text-primary">Admin</Link>}
                <button onClick={() => { setOpen(false); signOut(); }} className="text-left rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-secondary hover:text-secondary-foreground">Sign out</button>
              </>
            ) : (
              <Link to="/auth" onClick={() => setOpen(false)} className="rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-secondary hover:text-secondary-foreground">Sign in</Link>
            )}
            <Link to={user ? "/dashboard/new" : "/auth"} onClick={() => setOpen(false)} className="btn-primary btn-primary-hover mt-2">List Property</Link>
          </nav>
        </div>
      )}
      <SearchCommand open={searchOpen} onOpenChange={setSearchOpen} />
    </header>
  );
}

function LanguageToggle() {
  const { lang, setLang } = useLanguage();
  return (
    <button
      onClick={() => setLang(lang === "en" ? "sw" : "en")}
      aria-label={`Switch language to ${lang === "en" ? "Swahili" : "English"}`}
      title={lang === "en" ? "Badilisha lugha — Kiswahili" : "Switch language — English"}
      className="hidden md:grid h-10 w-10 place-items-center rounded-full border border-border text-foreground/75 hover:bg-secondary hover:text-secondary-foreground transition-colors"
    >
      <Languages className="h-4 w-4" />
      <span className="sr-only">{lang.toUpperCase()}</span>
    </button>
  );
}
