"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

const tabs: { href: string; label: string; icon: "dashboard" | "trends" | "insights" | "plan" | "profile" }[] = [
  { href: "/app", label: "Dashboard", icon: "dashboard" },
  { href: "/app/trends", label: "Trends", icon: "trends" },
  { href: "/app/insights", label: "Insights", icon: "insights" },
  { href: "/app/plan", label: "Plan", icon: "plan" },
  { href: "/app/profile", label: "Profile", icon: "profile" },
];

function TabIcon({ type, active }: { type: string; active: boolean }) {
  const base = "w-6 h-6 shrink-0";
  const stroke = active ? "text-neutral-900" : "text-slate-500";
  switch (type) {
    case "dashboard":
      return (
        <svg className={cn(base, stroke)} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
        </svg>
      );
    case "trends":
      return (
        <svg className={cn(base, stroke)} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
        </svg>
      );
    case "insights":
      return (
        <svg className={cn(base, stroke)} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
        </svg>
      );
    case "plan":
      return (
        <svg className={cn(base, stroke)} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
        </svg>
      );
    case "profile":
      return (
        <svg className={cn(base, stroke)} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
        </svg>
      );
    default:
      return null;
  }
}

/** Bottom tab bar for patient app (Dashboard, Trends, Insights, Plan, Profile). */
export function IndividualBottomNav() {
  const pathname = usePathname();

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur safe-area-pb"
      aria-label="Primary"
    >
      <div className="mx-auto flex max-w-4xl items-center justify-around px-2 py-2">
        {tabs.map(({ href, label, icon }) => {
          const active =
            pathname === href ||
            (href === "/app" && pathname === "/app") ||
            (href === "/app/plan" && pathname.startsWith("/app/plan"));
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex flex-col items-center gap-0.5 rounded-lg px-3 py-2 text-xs font-medium transition",
                active ? "text-neutral-900" : "text-slate-500 hover:text-slate-700"
              )}
            >
              <TabIcon type={icon} active={active} />
              <span>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
