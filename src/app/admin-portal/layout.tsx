import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";
import { AdminShell } from "./AdminShell";

/**
 * Secret admin portal. Only admins can access beyond sign-in.
 * No link from main app; URL is shared with admins directly.
 */
export default async function AdminPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const appUser = await getAppUser();
  // Allow unauthenticated users to see the admin sign-in page, but prevent non-admins from using the portal
  if (appUser && appUser.profile.role !== "admin") {
    redirect("/app");
  }

  const partnerName = appUser?.partnerName ?? "iXG BioSignal Admin";
  const isAdmin = !!appUser && appUser.profile.role === "admin";

  return (
    <AdminShell partnerName={partnerName} isAdmin={isAdmin}>
      {children}
    </AdminShell>
  );
}

