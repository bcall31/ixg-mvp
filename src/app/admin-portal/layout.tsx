import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";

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
  if (appUser && appUser.profile.role !== "admin") {
    redirect("/app");
  }
  return (
    <div className="min-h-screen bg-slate-100">
      {children}
    </div>
  );
}
