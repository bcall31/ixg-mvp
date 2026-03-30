import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";
import { hexToRgb, isLightHex } from "@/lib/theme";
import { AppNav } from "@/components/AppNav";
import { IndividualBottomNav } from "@/components/IndividualBottomNav";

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

  return {
    title: `${appUser.partnerName} | BioSignals Companion`,
    description: "Provider-branded molecular insights for your individuals.",
    // Favicon is always provided by the global app icons; do not override per-partner.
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
    redirect("/sign-in?next=/app&error=session");
  }

  if (appUser.profile.role === "admin") {
    redirect("/admin-portal/dashboard");
  }

  const theme = appUser.partnerTheme;
  const style = {
    "--partner-primary": hexToRgb(theme.primary_color),
    "--partner-accent": theme.accent_color ? hexToRgb(theme.accent_color) : hexToRgb(theme.primary_color),
  } as React.CSSProperties;

  const lightPrimary = isLightHex(theme.primary_color);

  const isPatient = appUser.profile.role === "patient";

  return (
    <div className="app-theme min-h-screen" style={style}>
      <AppNav
        appName={appUser.partnerName}
        role={appUser.profile.role}
        logoUrl={theme.logo_url}
        lightPrimary={lightPrimary}
      />
      <main
        className={`mx-auto max-w-4xl bg-white px-4 py-6 ${isPatient ? "pb-20" : ""}`}
      >
        {children}
      </main>
      {isPatient && <IndividualBottomNav />}
    </div>
  );
}
