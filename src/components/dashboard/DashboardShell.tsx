import { Logo } from "@/components/site/Logo";
import { PushInvite } from "@/components/site/PushNotifications";
import { isInstalledApp, unlinkPush } from "@/lib/push";
import { foxwoodWhatsappLink } from "@/lib/whatsapp";
import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useRoles } from "@/hooks/use-role";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import {
  LayoutDashboard, Home, PlusCircle, Inbox, Users2, CalendarDays, CalendarCheck,
  Star, Search, Heart, ShieldCheck, FileText, Settings, LogOut, Menu, X, Bell, UserCog, Receipt, Crown, RefreshCw,
  Phone, MessageCircle, Handshake, LifeBuoy, SlidersHorizontal, CheckCircle2, Building2, LineChart, FileSignature, Activity,
} from "lucide-react";
import { toast } from "sonner";

type NavItem = { to: string; label: string; icon: any; end?: boolean };

function useNav(): { section: string; items: NavItem[] }[] {
  const { isAdmin, isAgent } = useRoles();
  const sections: { section: string; items: NavItem[] }[] = [];

  sections.push({
    section: "Account",
    items: [
      { to: "/dashboard/account", label: "Overview", icon: LayoutDashboard },
      { to: "/dashboard/profile", label: "My profile", icon: UserCog },
      { to: "/dashboard/kyc", label: "Verify identity", icon: ShieldCheck },
      { to: "/dashboard/buyer", label: "Buyer tools", icon: Search },
      { to: "/dashboard/requests", label: "My property requests", icon: Search, end: true },
      { to: "/dashboard/requests/new", label: "Post a request", icon: PlusCircle },
      { to: "/favorites", label: "Favorites", icon: Heart },
      { to: "/saved-searches", label: "Saved searches", icon: Search },
      { to: "/dashboard/viewings", label: "My viewings", icon: CalendarDays, end: true },
      { to: "/dashboard/my-appointments", label: "Legacy appointments", icon: CalendarDays },
      { to: "/dashboard/offers", label: "Offer Center", icon: Handshake, end: true },
      { to: "/dashboard/messages", label: "Messages", icon: MessageCircle, end: true },
      { to: "/dashboard/my-applications", label: "My rental applications", icon: FileSignature },

      { to: "/dashboard/subscription", label: "My subscription", icon: Crown },
      { to: "/dashboard/payment-history", label: "Payment history", icon: Receipt },
      { to: "/dashboard/blog/new", label: "Write a blog", icon: FileText, end: true },
      { to: "/dashboard/blog", label: "My blog posts", icon: FileText, end: true },
      { to: "/dashboard/security", label: "Security & 2FA", icon: ShieldCheck },
      { to: "/dashboard/referrals", label: "Refer & earn", icon: Users2 },

    ],
  });


  if (isAgent || isAdmin) {
    sections.push({
      section: "Listings",
      items: [
        { to: "/dashboard", label: "My listings", icon: Home, end: true },
        { to: "/dashboard/new", label: "New listing", icon: PlusCircle },
        { to: "/dashboard/company-page", label: "My company page", icon: Building2 },
        { to: "/dashboard/bulk-import", label: "Bulk import (CSV)", icon: FileText },
        { to: "/dashboard/appeal", label: "Appeal a suspension", icon: FileText },
        { to: "/dashboard/inquiries", label: "Inquiries", icon: Inbox },
        { to: "/dashboard/leads", label: "CRM · Leads", icon: Users2 },
        { to: "/dashboard/crm", label: "CRM board", icon: LayoutDashboard },
        { to: "/dashboard/crm-settings", label: "CRM settings", icon: FileText },
        { to: "/dashboard/bookings", label: "Viewing bookings", icon: CalendarCheck },
        { to: "/dashboard/availability", label: "Viewing availability", icon: CalendarDays },
        { to: "/dashboard/appointments", label: "Appointments", icon: CalendarCheck },
        { to: "/dashboard/offers", label: "Offers received", icon: Handshake, end: true },
        { to: "/dashboard/applications", label: "Rental applications", icon: FileSignature },

        { to: "/dashboard/upgrade", label: "Upgrade", icon: Star },
        { to: "/dashboard/advertise", label: "Advertise", icon: PlusCircle },
        { to: "/dashboard/my-ads", label: "My ads", icon: Star },
        { to: "/dashboard/ad-analytics", label: "Ad analytics", icon: LayoutDashboard },
        { to: "/dashboard/insights", label: "Traffic insights", icon: LayoutDashboard },
        { to: "/dashboard/request-responses", label: "Request responses", icon: Inbox },

      ],
    });
  }

  if (isAdmin) {
    sections.push({
      section: "Admin",
      items: [
        { to: "/admin", label: "Moderation", icon: ShieldCheck, end: true },
        { to: "/admin/queue", label: "Approval queue", icon: CheckCircle2 },
        { to: "/admin/requests", label: "Property requests", icon: Search },
        { to: "/admin/offers", label: "Offer management", icon: Handshake },
        { to: "/admin/viewings", label: "Viewings oversight", icon: CalendarCheck },
        { to: "/admin/reports", label: "Flagged listings", icon: ShieldCheck },
        { to: "/admin/trust-safety", label: "Trust & safety", icon: ShieldCheck },
        { to: "/admin/support-view", label: "Support view (read-only)", icon: LifeBuoy },
        { to: "/admin/monitoring", label: "System health", icon: Activity },
        { to: "/admin/reviews", label: "Review moderation", icon: ShieldCheck },
        { to: "/admin/deletion-requests", label: "Deletion requests", icon: ShieldCheck },

        { to: "/admin/marketplace", label: "Scores & guides", icon: ShieldCheck },
        { to: "/admin/price-history", label: "Price history", icon: LineChart },
        { to: "/admin/analytics", label: "Analytics", icon: LayoutDashboard },
        { to: "/admin/visitors", label: "Visitors", icon: LineChart },
        { to: "/admin/payments", label: "Payments to check", icon: CheckCircle2 },
        { to: "/admin/companies", label: "Companies & claims", icon: Building2 },
        { to: "/admin/company-clicks", label: "Company clicks", icon: Building2 },

        { to: "/admin/users", label: "Users & roles", icon: UserCog },
        { to: "/admin/agents", label: "Invite agents", icon: UserCog },
        { to: "/admin/verifications", label: "Listing verifications", icon: ShieldCheck },
        { to: "/admin/kyc", label: "Agent KYC", icon: UserCog },

        { to: "/admin/packages", label: "Listing packages", icon: PlusCircle },
        { to: "/admin/ads", label: "Ad packages", icon: PlusCircle },
        { to: "/admin/ad-campaigns", label: "Ad campaigns", icon: ShieldCheck },
        { to: "/admin/subscriptions", label: "Subscriptions", icon: Star },
        { to: "/admin/notifications", label: "Notifications", icon: Bell },
        { to: "/admin/blog", label: "Blog submissions", icon: FileText },
        { to: "/admin/comments", label: "Blog comments", icon: MessageCircle },
        { to: "/admin/blog-packages", label: "Blog packages", icon: PlusCircle },
        { to: "/admin/tier-plans", label: "Agent tier plans", icon: PlusCircle },

       { to: "/admin/support", label: "Support inbox", icon: LifeBuoy },
       { to: "/admin/settings/support", label: "Support settings", icon: SlidersHorizontal },
      { to: "/admin/settings/about", label: "About page settings", icon: SlidersHorizontal },
      { to: "/admin/settings/about-content", label: "About services & process", icon: SlidersHorizontal },
       { to: "/admin/audit", label: "Audit logs", icon: ShieldCheck },
       { to: "/admin/scan-runs", label: "Subscription scan runs", icon: RefreshCw },
       { to: "/admin/pwa-analytics", label: "PWA install analytics", icon: LayoutDashboard },
       { to: "/admin/branding", label: "App branding & icons", icon: SlidersHorizontal },
      ],
    });
  }

  return sections;
}

export function DashboardShell({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { isAdmin, isAgent } = useRoles();
  const sections = useNav();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [open, setOpen] = useState(false);
  // Inside the installed app the invitation floats on every page instead.
  const [inApp, setInApp] = useState(true);
  useEffect(() => setInApp(isInstalledApp()), []);

  const roleLabel = isAdmin ? "Admin" : isAgent ? "Agent" : "Customer";

  const { data: unread } = useQuery({
    queryKey: ["notif-unread", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", user!.id).eq("read", false);
      return count ?? 0;
    },
    refetchInterval: 60_000,
  });

  // The number on the app icon follows the bell.
  useEffect(() => {
    if (unread === undefined) return;
    const nav = navigator as { setAppBadge?: (n: number) => Promise<void> };
    nav.setAppBadge?.(unread).catch(() => {});
  }, [unread]);

  async function signOut() {
    await unlinkPush();
    await supabase.auth.signOut();
    toast.success("Signed out");
    window.location.href = "/";
  }

  const isActive = (to: string, end?: boolean) =>
    end ? pathname === to : pathname === to || pathname.startsWith(to + "/");

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-muted/30">
      <div className="mx-auto max-w-[1400px] flex">
        {/* Sidebar */}
        <aside
          className={`${open ? "translate-x-0" : "-translate-x-full"} fixed inset-y-0 left-0 z-40 w-72 transform bg-primary text-primary-foreground transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0`}
        >
          <div className="flex h-16 items-center justify-between px-5 border-b border-white/10">
            <Link to="/" aria-label="Foxwood Properties — go to homepage"><Logo white size="h-11" /></Link>
            <button className="lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu"><X className="h-5 w-5" /></button>
          </div>

          <nav className="px-3 py-4 space-y-6 overflow-y-auto h-[calc(100%-4rem)]">
            {sections.map((s) => (
              <div key={s.section}>
                <div className="px-3 text-[10px] uppercase tracking-wider text-primary-foreground/60 font-semibold mb-2">{s.section}</div>
                <ul className="space-y-1">
                  {s.items.map((it) => {
                    const active = isActive(it.to, it.end);
                    return (
                      <li key={it.to}>
                        <Link
                          to={it.to}
                          onClick={() => setOpen(false)}
                          className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${active ? "bg-white/15 text-white" : "text-primary-foreground/80 hover:bg-white/10 hover:text-white"}`}
                        >
                          <it.icon className="h-4 w-4" /> {it.label}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}

            <div className="pt-4 border-t border-white/10">
              <div className="px-3 text-[10px] uppercase tracking-wider text-primary-foreground/60 font-semibold mb-2">Support</div>
              <div className="px-3 pb-3">
                <div className="text-xs text-primary-foreground/80 mb-2">Need help? Call or WhatsApp</div>
                <div className="text-sm font-semibold text-white">+254 759 556 026</div>
                <div className="mt-2 flex gap-2">
                  <a
                    href="tel:+254759556026"
                    onClick={() => { void import("@/lib/support").then(m => m.trackSupportClick("call", "dashboard")); }}
                    className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 px-2 py-1.5 text-xs font-semibold"
                  >
                    <Phone className="h-3.5 w-3.5" /> Call
                  </a>
                  <a
                    href={foxwoodWhatsappLink("dashboard")}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => { void import("@/lib/support").then(m => m.trackSupportClick("whatsapp", "dashboard")); }}
                    className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-[#25D366] hover:opacity-90 px-2 py-1.5 text-xs font-semibold"
                  >
                    <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                  </a>
                </div>
              </div>
              <button onClick={signOut} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-primary-foreground/80 hover:bg-white/10 hover:text-white">
                <LogOut className="h-4 w-4" /> Sign out
              </button>
            </div>
          </nav>
        </aside>

        {open && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setOpen(false)} />}

        {/* Main */}
        <div className="flex-1 min-w-0">
          {/* Topbar */}
          <div className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-border bg-background/95 backdrop-blur px-4 lg:px-6">
            <div className="flex items-center gap-3 min-w-0">
              <button className="lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu className="h-5 w-5" /></button>
              <div className="min-w-0">
                <div className="text-xs text-muted-foreground">Signed in as</div>
                <div className="text-sm font-semibold truncate max-w-[220px] sm:max-w-none">{user?.email}</div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-primary-soft text-primary text-xs font-semibold px-2.5 py-1">
                <ShieldCheck className="h-3 w-3" /> {roleLabel}
              </span>
              <Link to="/dashboard/account" className="relative rounded-full p-2 hover:bg-muted" aria-label="Notifications">
                <Bell className="h-5 w-5" />
                {(unread ?? 0) > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-secondary text-[10px] font-bold text-white px-1">{unread}</span>
                )}
              </Link>
              <Link to="/dashboard/account" className="rounded-full p-2 hover:bg-muted" aria-label="Account settings"><Settings className="h-5 w-5" /></Link>
            </div>
          </div>

          <div className="p-4 lg:p-6">{!inApp && <PushInvite />}{children}</div>
        </div>
      </div>
    </div>
  );
}
