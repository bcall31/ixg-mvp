import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getAppUser } from "@/lib/data";

export default async function PatientsPage() {
  const appUser = await getAppUser();
  if (!appUser || (appUser.profile.role !== "provider" && appUser.profile.role !== "admin")) return null;

  const supabase = await createClient();
  let patients: { id: string; full_name: string | null }[] = [];
  if (appUser.profile.partner_id) {
    const { data } = await supabase
      .from("profiles")
      .select("id, full_name")
      .eq("partner_id", appUser.profile.partner_id)
      .eq("role", "patient");
    patients = data ?? [];
  }

  return (
    <div>
      <h1 className="text-xl font-bold text-slate-900">Patients</h1>
      <p className="mt-1 text-sm text-slate-600">
        View results for patients in your program.
      </p>
      {patients.length > 0 ? (
        <ul className="mt-6 space-y-3">
          {patients.map((p) => (
            <li key={p.id}>
              <Link
                href={`/app/patients/${p.id}`}
                className="block rounded-xl border border-slate-200 bg-white p-4 hover:border-brand/30"
              >
                <span className="font-medium text-slate-900">{p.full_name ?? "Unnamed"}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-8 rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-600">
          <p>No patients in your partner program yet.</p>
        </div>
      )}
    </div>
  );
}
