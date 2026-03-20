import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { getAppUser } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { SignalPatternFormClient } from "../SignalPatternFormClient";
import { emptySignalPatternForm, rowToFormValues } from "../signalPatternFormValues";

export default async function AdminSignalPatternEditPage({
  params,
}: {
  params: Promise<{ patternId: string }>;
}) {
  const { patternId: rawId } = await params;
  const patternId = decodeURIComponent(rawId);

  const appUser = await getAppUser();
  if (!appUser) redirect(`/sign-in?next=/admin-portal/signals/${encodeURIComponent(patternId)}`);
  if (appUser.profile.role !== "admin") redirect("/app");

  const isNew = patternId === "new";

  if (isNew) {
    return (
      <div className="space-y-6">
        <Link href="/admin-portal/signals" className="text-sm font-medium text-brand hover:underline">
          ← All patterns
        </Link>
        <h1 className="text-xl font-bold text-slate-900">New signal pattern</h1>
        <SignalPatternFormClient isNew initial={emptySignalPatternForm()} />
      </div>
    );
  }

  const supabase = await createClient();
  const { data: row, error } = await supabase.from("signal_patterns").select("*").eq("pattern_id", patternId).single();

  if (error || !row) notFound();

  return (
    <div className="space-y-6">
      <Link href="/admin-portal/signals" className="text-sm font-medium text-brand hover:underline">
        ← All patterns
      </Link>
      <h1 className="text-xl font-bold text-slate-900">Edit {patternId}</h1>
      <SignalPatternFormClient isNew={false} initial={rowToFormValues(row as Record<string, unknown>)} />
    </div>
  );
}
