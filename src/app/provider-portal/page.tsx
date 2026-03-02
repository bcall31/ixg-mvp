import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";
import { ProviderPortalSignIn } from "./ProviderPortalSignIn";

export default async function ProviderPortalPage() {
  const appUser = await getAppUser();
  if (appUser && appUser.profile.role === "provider") {
    redirect("/provider-portal/dashboard");
  }
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-xl font-bold text-slate-900">Provider portal</h1>
        <p className="mt-1 text-sm text-slate-600">
          Sign in to manage your company branding and settings.
        </p>
        <ProviderPortalSignIn />
      </div>
    </main>
  );
}
