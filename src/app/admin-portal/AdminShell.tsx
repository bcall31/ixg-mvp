"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { signOutAndRedirect } from "@/lib/auth/signOutAndRedirect";
import { cn } from "@/lib/cn";
import IxgLogo from "@/img/IXG BSC app logo.png";

interface AdminShellProps {
  partnerName: string;
  isAdmin: boolean;
  isProvider: boolean;
  children: React.ReactNode;
}

const adminNavItems = [
  { href: "/admin-portal/dashboard", label: "Dashboard" },
  { href: "/admin-portal/data-entry", label: "Data Entry" },
  { href: "/admin-portal/panels", label: "Panels" },
  { href: "/admin-portal/individuals", label: "Individuals" },
  { href: "/admin-portal/providers", label: "Providers" },
  { href: "/admin-portal/markers", label: "Markers" },
  { href: "/admin-portal/interventions", label: "Interventions" },
  { href: "/admin-portal/signals", label: "Signals" },
  { href: "/admin-portal/settings", label: "Settings" },
];

const providerNavItems = [
  { href: "/admin-portal/dashboard", label: "Dashboard" },
  { href: "/admin-portal/optimization-plans", label: "Optimization plans" },
  { href: "/admin-portal/settings", label: "Settings" },
];

const PROVIDER_CUSTOM_INTERVENTION_PATH = "/admin-portal/custom-intervention-information";

export function AdminShell({ partnerName: _partnerName, isAdmin, isProvider, children }: AdminShellProps) {
  const showShell = isAdmin || isProvider;
  const navItems = isAdmin ? adminNavItems : providerNavItems;
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  /** Providers who open custom intervention from the app dashboard: no drawer / hamburger snoop surface. */
  const providerMinimalChrome =
    isProvider && (pathname ?? "").startsWith(PROVIDER_CUSTOM_INTERVENTION_PATH);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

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

  function handleSignOut() {
    signOutAndRedirect("/admin-portal");
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-100">
      {showShell && (
        <>
          <header className="sticky top-0 z-30 border-b border-slate-700 bg-slate-800/95 backdrop-blur">
            <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4">
              {providerMinimalChrome ? (
                <div className="flex min-w-0 items-center gap-2">
                  <span className="inline-flex items-center rounded-full bg-white px-3 py-1 shadow-sm">
                    <Image
                      src={IxgLogo}
                      alt="iXG BioSignals Companion"
                      className="h-6 w-auto"
                      priority
                    />
                  </span>
                </div>
              ) : (
                <Link
                  href="/admin-portal/dashboard"
                  className="flex min-w-0 items-center gap-2 rounded focus:outline-none focus:ring-2 focus:ring-brand focus:ring-offset-2 focus:ring-offset-slate-800"
                >
                  <span className="inline-flex items-center rounded-full bg-white px-3 py-1 shadow-sm">
                    <Image
                      src={IxgLogo}
                      alt="iXG BioSignals Companion"
                      className="h-6 w-auto"
                      priority
                    />
                  </span>
                </Link>
              )}
              {providerMinimalChrome ? (
                <Link
                  href="/app/dashboard"
                  className="shrink-0 text-sm font-medium text-slate-200 hover:text-white hover:underline"
                >
                  Back to provider dashboard
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => setMenuOpen((open) => !open)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-700 hover:text-white focus:outline-none focus:ring-2 focus:ring-brand focus:ring-offset-2 focus:ring-offset-slate-800"
                  aria-label={menuOpen ? "Close menu" : "Open menu"}
                >
                  <span className="relative flex h-4 w-4 flex-col items-center justify-between">
                    <span
                      className={cn(
                        "block h-0.5 w-full rounded-full bg-current transition-transform",
                        menuOpen ? "translate-y-1.5 rotate-45" : "translate-y-0 rotate-0"
                      )}
                    />
                    <span
                      className={cn(
                        "block h-0.5 w-full rounded-full bg-current transition-opacity",
                        menuOpen ? "opacity-0" : "opacity-100"
                      )}
                    />
                    <span
                      className={cn(
                        "block h-0.5 w-full rounded-full bg-current transition-transform",
                        menuOpen ? "-translate-y-1.5 -rotate-45" : "translate-y-0 rotate-0"
                      )}
                    />
                  </span>
                </button>
              )}
            </div>
          </header>

          {!providerMinimalChrome ? (
            <>
              {/* Overlay */}
              <div
                className={cn(
                  "fixed inset-0 z-40 bg-black/30 transition-opacity",
                  menuOpen ? "opacity-100" : "pointer-events-none opacity-0"
                )}
                onClick={() => setMenuOpen(false)}
                aria-hidden
              />

              {/* Drawer */}
              <aside
                className={cn(
                  "fixed top-0 right-0 z-50 h-full w-72 max-w-[80vw] border-l border-slate-700 bg-slate-800 shadow-2xl transition-transform duration-200 ease-out",
                  menuOpen ? "translate-x-0" : "translate-x-full"
                )}
                aria-label="Admin navigation"
              >
                <div className="flex h-14 items-center justify-between border-b border-slate-700 px-4">
                  <span className="text-sm font-medium text-slate-300">{isAdmin ? "Admin menu" : "Menu"}</span>
                  <button
                    type="button"
                    onClick={() => setMenuOpen(false)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-700 hover:text-white"
                    aria-label="Close menu"
                  >
                    ×
                  </button>
                </div>
                <nav className="flex flex-col p-2">
                  {navItems.map((item) => {
                    const active =
                      pathname === item.href || (item.href !== "/admin-portal" && pathname.startsWith(item.href));
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMenuOpen(false)}
                        className={cn(
                          "rounded-lg px-4 py-3 text-sm font-medium",
                          active ? "bg-[#3066CC]/20 text-white" : "text-slate-300 hover:bg-slate-700 hover:text-white"
                        )}
                      >
                        {item.label}
                      </Link>
                    );
                  })}
                  <div className="mt-2 border-t border-slate-700 pt-2">
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="w-full rounded-lg px-4 py-3 text-left text-sm font-medium text-red-400 hover:bg-slate-700 hover:text-red-300"
                    >
                      Sign out
                    </button>
                  </div>
                </nav>
              </aside>
            </>
          ) : null}
        </>
      )}

      <main className="mx-auto flex-1 w-full max-w-6xl px-4 py-8">{children}</main>
      {showShell && isAdmin && (
        <footer className="border-t border-slate-200 bg-slate-100">
          <div className="mx-auto max-w-6xl px-4 py-4">
            <p className="text-xs text-slate-500">Admin portal</p>
          </div>
        </footer>
      )}
    </div>
  );
}

