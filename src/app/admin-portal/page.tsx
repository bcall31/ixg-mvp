import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";
import { AdminPortalSignIn } from "./AdminPortalSignIn";

export default async function AdminPortalPage() {
  const appUser = await getAppUser();
  if (appUser && appUser.profile.role === "admin") {
    redirect("/admin-portal/dashboard");
  }
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-xl font-bold text-slate-900">Admin portal</h1>
        <p className="mt-1 text-sm text-slate-600">
          Sign in to manage providers and settings.
        </p>
        <AdminPortalSignIn />
      </div>
    </main>
  );
}
