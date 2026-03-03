import { createClient } from "@/lib/supabase/server";
import { getAppUser } from "@/lib/data";

export default async function AdminPage() {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "admin") return null;

  const supabase = await createClient();
  let users: { id: string; full_name: string | null; role: string }[] = [];
  if (appUser.profile.partner_id) {
    const { data } = await supabase
      .from("profiles")
      .select("id, full_name, role")
      .eq("partner_id", appUser.profile.partner_id);
    users = data ?? [];
  }

  return (
    <div>
      <h1 className="text-xl font-bold text-slate-900">Provider admin</h1>
      <p className="mt-1 text-sm text-slate-600">
        Users and settings for {appUser.partnerName}.
      </p>
      <section className="mt-8 rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="font-semibold text-slate-800">Users</h2>
        {users.length > 0 ? (
          <ul className="mt-4 space-y-2">
            {users.map((u) => (
              <li key={u.id} className="flex items-center justify-between text-sm">
                <span className="text-slate-700">{u.full_name ?? u.id}</span>
                <span className="rounded bg-slate-100 px-2 py-0.5 capitalize text-slate-600">{u.role}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-slate-500">No users in this provider organization yet.</p>
        )}
      </section>
      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="font-semibold text-slate-800">Branding & CTAs</h2>
        <p className="mt-2 text-sm text-slate-600">
          Configure logo, colors, and CTA links in the database (`partners` table) or via a future provider admin UI.
        </p>
      </section>
    </div>
  );
}
