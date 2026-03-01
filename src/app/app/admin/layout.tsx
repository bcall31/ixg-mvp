import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const appUser = await getAppUser();
  if (!appUser) redirect("/sign-in?next=/app/admin");
  if (appUser.profile.role !== "admin") redirect("/app");
  return <>{children}</>;
}
