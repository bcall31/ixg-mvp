import Link from "next/link";
import { getAppUser, getProviderIndividualsWithStatus } from "@/lib/data";
import { CreateIndividualForm } from "./CreateIndividualForm";
import { ResendInviteButton } from "./ResendInviteButton";

export default async function PatientsPage() {
  const appUser = await getAppUser();
  if (!appUser || (appUser.profile.role !== "provider" && appUser.profile.role !== "admin")) return null;

  const patients = appUser.profile.partner_id
    ? await getProviderIndividualsWithStatus(appUser.profile.partner_id)
    : [];

  return (
    <div>
      <h1 className="text-xl font-bold text-slate-900">Individuals</h1>
      <p className="mt-1 text-sm text-slate-600">
        View results for individuals in your program and invite new individuals.
      </p>
      {appUser.profile.role === "provider" && (
        <div className="mt-6">
          <CreateIndividualForm />
        </div>
      )}
      {patients.length > 0 ? (
        <ul className="mt-6 space-y-3">
          {patients.map((p) => (
            <li key={p.id}>
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 hover:border-brand/30">
                <Link href={`/app/individuals/${p.id}`} className="flex-1">
                  <span className="font-medium text-slate-900">{p.full_name ?? "Unnamed"}</span>
                  <span
                    className={
                      p.status === "invited"
                        ? "ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800"
                        : "ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800"
                    }
                  >
                    {p.status === "invited" ? "Unconfirmed" : "Active"}
                  </span>
                </Link>
                {appUser.profile.role === "provider" && (
                  <div className="ml-4">
                    <ResendInviteButton patientId={p.id} />
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-8 rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-600">
          <p>No individuals in your provider program yet.</p>
        </div>
      )}
    </div>
  );
}
