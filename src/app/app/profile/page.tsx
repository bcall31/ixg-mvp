import { getAppUser } from "@/lib/data";
import { IndividualBreadcrumbs } from "@/components/IndividualBreadcrumbs";
import { ProfileCardClient } from "./ProfileCardClient";

export default async function ProfilePage() {
  const appUser = await getAppUser();
  if (!appUser) return null;

  return (
    <div>
      <IndividualBreadcrumbs
        items={[{ label: "Dashboard", href: "/app" }, { label: "Profile" }]}
      />
      <h1 className="text-xl font-bold text-slate-900">Profile</h1>
      <p className="mt-1 text-sm text-slate-600">
        Your account and preferences.
      </p>
      <ProfileCardClient
        fullName={appUser.profile.full_name}
        email={appUser.email}
        partnerName={appUser.partnerName}
      />
    </div>
  );
}
