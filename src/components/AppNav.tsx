"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import type { AppRole } from "@/lib/types";
import { signOutAndRedirect } from "@/lib/auth/signOutAndRedirect";
import { NotificationsPanel } from "@/components/notifications/NotificationsPanel";
import { createClient } from "@/lib/supabase/client";
import IxgLogo from "@/img/IXG BSC app logo.png";

type NavIconType = "home" | "chart" | "doc" | "person" | "users" | "cog" | "plan";

/** Patient hamburger menu (includes Optimization Plan). */
const patientNavItems: { href: string; label: string; icon: NavIconType }[] = [
  { href: "/app", label: "Results", icon: "home" },
  { href: "/app/history", label: "History", icon: "chart" },
  { href: "/app/plan", label: "Optimization Plan", icon: "plan" },
  { href: "/app/resources", label: "Resources", icon: "doc" },
  { href: "/app/profile", label: "Profile", icon: "person" },
];

/** Same as patient but no Optimization Plan — admins manage plans in admin portal only. */
const adminNavItems: { href: string; label: string; icon: NavIconType }[] = [
  { href: "/app", label: "Results", icon: "home" },
  { href: "/app/history", label: "History", icon: "chart" },
  { href: "/app/resources", label: "Resources", icon: "doc" },
  { href: "/app/profile", label: "Profile", icon: "person" },
];

function navItemsForRole(role: AppRole): { href: string; label: string; icon: NavIconType }[] {
  if (role === "provider") {
    return [
      { href: "/app/dashboard", label: "Dashboard", icon: "chart" },
      { href: "/app/provider", label: "Provider", icon: "cog" },
      { href: "/app/individuals", label: "Individuals", icon: "users" },
      { href: "/app/optimization-reports", label: "Optimization Plans", icon: "doc" },
      { href: "/app/profile", label: "Profile", icon: "person" },
    ];
  }

  if (role === "admin") {
    const items = [...adminNavItems];
    items.splice(2, 0, { href: "/app/individuals", label: "Individuals", icon: "users" });
    items.push({ href: "/app/admin", label: "Admin", icon: "cog" });
    return items;
  }

  return [...patientNavItems];
}

function NavIcon({ type }: { type: NavIconType }) {
  const base = "w-6 h-6 shrink-0";
  switch (type) {
    case "users":
      return (
        <svg className={base} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
        </svg>
      );
    case "cog":
      // Use a simple building icon for provider/admin settings
      return (
        <svg className={base} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M3 21h18M5 21V7a2 2 0 012-2h10a2 2 0 012 2v14M9 21v-4a1 1 0 011-1h4a1 1 0 011 1v4M9 9h.01M9 12h.01M9 15h.01M12 9h.01M12 12h.01M12 15h.01M15 9h.01M15 12h.01M15 15h.01"
          />
        </svg>
      );
    case "home":
      return (
        <svg className={base} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
        </svg>
      );
    case "chart":
      return (
        <svg className={base} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
        </svg>
      );
    case "doc":
      return (
        <svg className={base} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
      );
    case "person":
      return (
        <svg className={base} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
        </svg>
      );
    case "plan":
      return (
        <svg className={base} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"
          />
        </svg>
      );
    default:
      return null;
  }
}

function HamburgerIcon({ open }: { open: boolean }) {
  return (
    <span className="relative flex h-6 w-6 flex-col items-center justify-center gap-1.5">
      <span
        className={cn(
          "block h-0.5 w-5 rounded-full bg-current transition-all",
          open ? "translate-y-2 rotate-45" : "translate-y-0 rotate-0"
        )}
      />
      <span
        className={cn(
          "block h-0.5 w-5 rounded-full bg-current transition-all",
          open ? "scale-x-0 opacity-0" : "scale-x-100 opacity-100"
        )}
      />
      <span
        className={cn(
          "block h-0.5 w-5 rounded-full bg-current transition-all",
          open ? "-translate-y-2 -rotate-45" : "translate-y-0 rotate-0"
        )}
      />
    </span>
  );
}

interface AppNavProps {
  appName: string;
  role: AppRole;
  logoUrl?: string | null;
  lightPrimary?: boolean;
}

/** Top header with hamburger menu; drawer contains Results, History, Resources, Profile, etc. */
export function AppNav({ appName, role, logoUrl, lightPrimary }: AppNavProps) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const navItems = navItemsForRole(role);

  function handleSignOut() {
    setMenuOpen(false);
    signOutAndRedirect();
  }

  // Close drawers on route change (e.g. after clicking a link)
  useEffect(() => {
    setMenuOpen(false);
    setNotificationsOpen(false);
  }, [pathname]);

  useEffect(() => {
    const supabase = createClient();
    void supabase.auth.getUser().then(async ({ data: authData }) => {
      const userId = authData.user?.id;
      if (!userId) {
        setUnreadCount(0);
        return;
      }
      const { count } = await supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("recipient_id", userId)
        .is("read_at", null);
      setUnreadCount(count ?? 0);
    });
  }, [pathname]);

  // Prevent body scroll when drawer is open on mobile
  useEffect(() => {
    if (menuOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-brand-accent/30 bg-brand text-white shadow-sm backdrop-blur">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4">
          <Link
            href="/app"
            className="flex items-center gap-2 rounded focus:outline-none focus:ring-2 focus:ring-brand-accent focus:ring-offset-2 focus:ring-offset-transparent"
          >
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={appName}
                className="h-12 max-h-12 w-auto max-w-[220px] object-contain"
              />
            ) : (
              <Image
                src={IxgLogo}
                alt={appName}
                className="h-10 w-auto"
                priority
              />
            )}
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                setNotificationsOpen((open) => !open);
                setMenuOpen(false);
              }}
              className={cn(
                "relative flex h-10 w-10 shrink-0 items-center justify-center rounded-lg focus:outline-none focus:ring-2 focus:ring-white/80 focus:ring-offset-2 focus:ring-offset-brand",
                lightPrimary
                  ? "text-slate-800 hover:bg-black/5 hover:text-slate-900"
                  : "text-white/90 hover:bg-white/10 hover:text-white"
              )}
              aria-label={notificationsOpen ? "Close notifications" : "Open notifications"}
            >
              <svg
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
                />
              </svg>
              {unreadCount > 0 ? (
                <span className="absolute -mt-6 ml-5 inline-flex min-w-[1.15rem] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              ) : null}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                setMenuOpen((o) => !o);
                setNotificationsOpen(false);
              }}
              className={cn(
                "flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg focus:outline-none focus:ring-2 focus:ring-white/80 focus:ring-offset-2 focus:ring-offset-brand",
                lightPrimary
                  ? "text-slate-800 hover:bg-black/5 hover:text-slate-900"
                  : "text-white/90 hover:bg-white/10 hover:text-white"
              )}
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              aria-expanded={menuOpen}
            >
              <HamburgerIcon open={menuOpen} />
            </button>
          </div>
        </div>
      </header>

      {/* Overlay: tap to close (all breakpoints) */}
      <div
        className={cn(
          "fixed inset-0 z-40 bg-black/30 transition-opacity duration-200",
          menuOpen || notificationsOpen ? "opacity-100" : "pointer-events-none opacity-0"
        )}
        onClick={() => {
          setMenuOpen(false);
          setNotificationsOpen(false);
        }}
        aria-hidden
      />

      {/* Drawer */}
      <aside
        className={cn(
          "fixed top-0 right-0 z-50 h-full w-72 max-w-[85vw] border-l border-slate-200 bg-white shadow-2xl transition-transform duration-200 ease-out",
          menuOpen ? "translate-x-0" : "translate-x-full"
        )}
        aria-label="Main navigation"
        aria-hidden={!menuOpen}
      >
        <div className="flex h-14 items-center justify-between border-b border-slate-100 px-4">
          <span className="text-sm font-medium text-slate-500">Menu</span>
          <button
            type="button"
            onClick={() => setMenuOpen(false)}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
            aria-label="Close menu"
          >
            <HamburgerIcon open={true} />
          </button>
        </div>
        <nav className="flex flex-col p-2">
          {navItems.map(({ href, label, icon }) => {
            const active =
              pathname === href ||
              (href === "/app/plan" && pathname.startsWith("/app/plan")) ||
              (href === "/app/optimization-reports" && pathname.startsWith("/app/optimization-reports")) ||
              (href !== "/app" &&
                href !== "/app/plan" &&
                href !== "/app/optimization-reports" &&
                pathname.startsWith(`${href}/`));
            return (
              <Link
                key={href}
                href={href}
                onClick={() => setMenuOpen(false)}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-4 py-3 text-left text-base font-medium transition",
                  active ? "bg-neutral-100 text-neutral-950" : "text-slate-700 hover:bg-slate-50"
                )}
              >
                <NavIcon type={icon} />
                {label}
              </Link>
            );
          })}
          <div className="mt-2 border-t border-slate-100 pt-2">
            <button
              type="button"
              onClick={handleSignOut}
              className="flex w-full items-center justify-between rounded-lg px-4 py-3 text-left text-base font-medium text-red-600 hover:bg-red-50"
            >
              <span>Sign out</span>
            </button>
          </div>
        </nav>
      </aside>

      {/* Notifications side panel */}
      <NotificationsPanel
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        onUnreadCountChange={setUnreadCount}
        role={role}
      />
    </>
  );
}
