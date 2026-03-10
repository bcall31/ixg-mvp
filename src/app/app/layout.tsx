import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";
import { hexToRgb } from "@/lib/theme";
import { AppNav } from "@/components/AppNav";
import { PatientBottomNav } from "@/components/PatientBottomNav";

export async function generateMetadata(): Promise<Metadata> {
  let appUser = null;
  try {
    appUser = await getAppUser();
  } catch {
    // ignore, fall back to default metadata
  }

  if (!appUser) {
    return {
      title: "iXG BioSignals Companion",
      description: "Provider-branded molecular insights for your individuals.",
    };
  }

  const icons = appUser.partnerTheme.logo_url
    ? {
        icon: appUser.partnerTheme.logo_url,
      }
    : undefined;

  return {
    title: `${appUser.partnerName} | BioSignals Companion`,
    description: "Provider-branded molecular insights for your individuals.",
    icons,
  };
}

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let appUser;
  try {
    appUser = await getAppUser();
  } catch {
    redirect("/sign-in?next=/app&error=session");
  }
  if (!appUser) {
    redirect("/sign-in?next=/app");
  }

  if (appUser.profile.role === "admin") {
    redirect("/admin-portal/dashboard");
  }

  const theme = appUser.partnerTheme;
  const style = {
    "--partner-primary": hexToRgb(theme.primary_color),
    "--partner-accent": theme.accent_color ? hexToRgb(theme.accent_color) : hexToRgb(theme.primary_color),
  } as React.CSSProperties;

  const isPatient = appUser.profile.role === "patient";

  return (
    <div className="app-theme min-h-screen" style={style}>
      <AppNav appName={appUser.partnerName} role={appUser.profile.role} />
      <main
        className={`mx-auto max-w-4xl px-4 py-6 ${isPatient ? "pb-20" : ""}`}
      >
        {children}
      </main>
      {isPatient && <PatientBottomNav />}
    </div>
  );
}
