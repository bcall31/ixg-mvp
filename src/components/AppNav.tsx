"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import type { AppRole } from "@/lib/types";

type NavIconType = "home" | "chart" | "doc" | "person" | "users" | "cog";

const baseNavItems: { href: string; label: string; icon: NavIconType }[] = [
  { href: "/app", label: "Home", icon: "home" },
  { href: "/app/history", label: "History", icon: "chart" },
  { href: "/app/resources", label: "Resources", icon: "doc" },
  { href: "/app/profile", label: "Profile", icon: "person" },
];

function navItemsForRole(role: AppRole): { href: string; label: string; icon: NavIconType }[] {
  const items: { href: string; label: string; icon: NavIconType }[] = [...baseNavItems];
  if (role === "provider" || role === "admin") {
    items.splice(2, 0, { href: "/app/patients", label: "Patients", icon: "users" });
  }
  if (role === "admin") {
    items.push({ href: "/app/admin", label: "Admin", icon: "cog" });
  }
  return items;
}

function NavIcon({ type }: { type: NavIconType }) {
  const base = "w-6 h-6";
  switch (type) {
    case "users":
      return (
        <svg className={base} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
        </svg>
      );
    case "cog":
      return (
        <svg className={base} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 2.31.826 1.37 1.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 2.31-1.37 1.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-2.31-.826-1.37-1.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-2.31 1.37-1.37.996.608 2.296.07 2.572-1.065z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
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
    default:
      return null;
  }
}

interface AppNavProps {
  appName: string;
  role: AppRole;
}

/** Desktop: top nav bar. Mobile: fixed bottom nav. */
export function AppNav({ appName, role }: AppNavProps) {
  const pathname = usePathname();
  const navItems = navItemsForRole(role);

  return (
    <>
      {/* Desktop: top nav (hidden on mobile) */}
      <header className="sticky top-0 z-10 hidden border-b border-slate-200 bg-white/95 backdrop-blur md:block">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4">
          <span className="font-semibold text-slate-800">{appName}</span>
          <nav className="flex items-center gap-6 text-sm">
            {navItems.map(({ href, label, icon }) => (
              <Link
                key={href}
                href={href}
                className={cn(
                  "flex items-center gap-2 text-slate-600 hover:text-brand",
                  pathname === href || (href !== "/app" && pathname.startsWith(href))
                    ? "font-medium text-brand"
                    : ""
                )}
              >
                <NavIcon type={icon} />
                {label}
              </Link>
            ))}
          </nav>
        </div>
      </header>

      {/* Mobile: bottom nav (visible only on small screens) */}
      <nav className="fixed bottom-0 left-0 right-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur md:hidden">
        <div className="mx-auto flex max-w-lg items-center justify-around px-2 py-2">
          {navItems.map(({ href, label, icon }) => {
            const active = pathname === href || (href !== "/app" && pathname.startsWith(href));
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  "flex flex-col items-center gap-0.5 rounded-lg px-4 py-2 text-xs transition",
                  active ? "text-brand font-medium" : "text-slate-500"
                )}
              >
                <NavIcon type={icon} />
                {label}
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
