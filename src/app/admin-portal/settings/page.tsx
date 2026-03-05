import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";
import { ChangePasswordClient } from "./ChangePasswordClient";

export default async function AdminSettingsPage() {
  const appUser = await getAppUser();
  if (!appUser) redirect("/app");
  if (appUser.profile.role !== "admin" && appUser.profile.role !== "provider") redirect("/app");

  const isProvider = appUser.profile.role === "provider";

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-xl font-bold text-slate-900">Settings</h1>
      <p className="mt-1 text-sm text-slate-600">
        {isProvider ? "Manage your account settings." : "Manage your admin account settings."}
      </p>
      <ChangePasswordClient />
    </div>
  );
}

