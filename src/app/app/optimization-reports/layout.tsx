import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";

export default async function OptimizationReportsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const appUser = await getAppUser();
  if (!appUser) redirect("/sign-in?next=/app/optimization-reports");
  if (appUser.profile.role !== "provider") {
    redirect("/app");
  }
  return <>{children}</>;
}
