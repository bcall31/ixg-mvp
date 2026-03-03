import { getAppUser } from "@/lib/data";
import { SignOutButton } from "./SignOutButton";

export default async function ProfilePage() {
  const appUser = await getAppUser();
  if (!appUser) return null;

  return (
    <div>
      <h1 className="text-xl font-bold text-slate-900">Profile</h1>
      <p className="mt-1 text-sm text-slate-600">
        Your account and preferences.
      </p>
      <div className="mt-8 rounded-xl border border-slate-200 bg-white p-6">
        <dl className="space-y-3">
          <div>
            <dt className="text-sm font-medium text-slate-500">Name</dt>
            <dd className="text-slate-900">{appUser.profile.full_name || "—"}</dd>
          </div>
          <div>
            <dt className="text-sm font-medium text-slate-500">Email</dt>
            <dd className="text-slate-900">{appUser.email || "—"}</dd>
          </div>
          <div>
            <dt className="text-sm font-medium text-slate-500">Role</dt>
            <dd className="capitalize text-slate-900">{appUser.profile.role}</dd>
          </div>
          <div>
            <dt className="text-sm font-medium text-slate-500">Provider</dt>
            <dd className="text-slate-900">{appUser.partnerName}</dd>
          </div>
        </dl>
        <SignOutButton className="mt-8" />
      </div>
    </div>
  );
}
