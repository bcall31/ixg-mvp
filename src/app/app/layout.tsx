import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";
import { AppNav } from "@/components/AppNav";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const appUser = await getAppUser();
  if (!appUser) {
    redirect("/sign-in?next=/app");
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-20 md:pb-0">
      <AppNav appName={appUser.partnerName} role={appUser.profile.role} />
      <main className="mx-auto max-w-4xl px-4 py-6">{children}</main>
    </div>
  );
}
