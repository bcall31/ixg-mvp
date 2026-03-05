import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";

export default async function AdminPortalPage() {
  const appUser = await getAppUser();
  const role = appUser?.profile.role;
  if (!appUser) {
    redirect("/sign-in?next=/admin-portal");
  }
  if (role === "admin" || role === "provider") {
    redirect("/admin-portal/dashboard");
  }
  redirect("/app");
}
