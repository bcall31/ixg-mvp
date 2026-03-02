import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";

/**
 * Secret provider portal. Only providers can access beyond sign-in.
 * No link from main app; URL is shared with providers directly.
 */
export default async function ProviderPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const appUser = await getAppUser();
  // Allow unauthenticated (sign-in page) or providers only
  if (appUser && appUser.profile.role !== "provider") {
    redirect("/app");
  }
  return (
    <div className="min-h-screen bg-slate-100">
      {children}
    </div>
  );
}
