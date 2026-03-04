"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/cn";

interface AdminShellProps {
  partnerName: string;
  isAdmin: boolean;
  children: React.ReactNode;
}

const navItems = [
  { href: "/admin-portal/dashboard", label: "Dashboard" },
  { href: "/admin-portal/providers", label: "Providers" },
  { href: "/admin-portal/result-forms", label: "Result Forms" },
  { href: "/admin-portal/markers", label: "Markers" },
  { href: "/admin-portal/settings", label: "Settings" },
];

export function AdminShell({ partnerName, isAdmin, children }: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);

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

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/admin-portal");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-slate-100">
      {isAdmin && (
        <>
          <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
            <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-4">
              <div className="flex flex-col">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Admin
                </span>
                <span className="text-sm font-semibold text-slate-800 truncate max-w-[12rem]">
                  {partnerName}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMenuOpen((open) => !open)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand focus:ring-offset-2"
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
            </div>
          </header>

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
              "fixed top-0 right-0 z-50 h-full w-72 max-w-[80vw] border-l border-slate-200 bg-white shadow-2xl transition-transform duration-200 ease-out",
              menuOpen ? "translate-x-0" : "translate-x-full"
            )}
            aria-label="Admin navigation"
          >
            <div className="flex h-14 items-center justify-between border-b border-slate-100 px-4">
              <span className="text-sm font-medium text-slate-600">Admin menu</span>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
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
                      active ? "bg-brand/10 text-brand" : "text-slate-700 hover:bg-slate-50"
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}
              <div className="mt-2 border-t border-slate-100 pt-2">
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full rounded-lg px-4 py-3 text-left text-sm font-medium text-red-600 hover:bg-red-50"
                >
                  Sign out
                </button>
              </div>
            </nav>
          </aside>
        </>
      )}

      <main className="mx-auto max-w-2xl px-4 py-8">{children}</main>
    </div>
  );
}

