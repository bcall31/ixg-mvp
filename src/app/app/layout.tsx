import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";
import { hexToRgb } from "@/lib/theme";
import { AppNav } from "@/components/AppNav";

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

  return (
    <div className="app-theme min-h-screen bg-slate-50" style={style}>
      <AppNav appName={appUser.partnerName} role={appUser.profile.role} />
      <main className="mx-auto max-w-4xl px-4 py-6">{children}</main>
    </div>
  );
}
