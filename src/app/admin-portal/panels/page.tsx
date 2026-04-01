import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";
import { AdminPanelsClient } from "./AdminPanelsClient";

export default async function AdminPanelsPage() {
  const appUser = await getAppUser();
  if (!appUser) redirect("/sign-in?next=/admin-portal/panels");
  if (appUser.profile.role !== "admin") {
    redirect("/admin-portal/dashboard");
  }

  return <AdminPanelsClient />;
}
