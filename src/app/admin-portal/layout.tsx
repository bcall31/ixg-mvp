import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";
import { AdminShell } from "./AdminShell";

/**
 * Partner portal for admins and providers. Unauthenticated users are
 * redirected to /sign-in?next=/admin-portal. No link from main app.
 */
export default async function AdminPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const appUser = await getAppUser();
  if (!appUser) {
    redirect("/sign-in?next=/admin-portal");
  }
  const role = appUser.profile.role;
  if (role !== "admin" && role !== "provider") {
    redirect("/app");
  }

  const partnerName = appUser?.partnerName ?? (role === "provider" ? "Provider" : "iXpressGenes Admin");
  const isAdmin = role === "admin";
  const isProvider = role === "provider";

  return (
    <AdminShell partnerName={partnerName} isAdmin={isAdmin} isProvider={isProvider}>
      {children}
    </AdminShell>
  );
}

