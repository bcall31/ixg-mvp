import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";

export default async function PatientsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const appUser = await getAppUser();
  if (!appUser) redirect("/sign-in?next=/app/individuals");
  if (appUser.profile.role !== "provider" && appUser.profile.role !== "admin") redirect("/app");
  return <>{children}</>;
}
