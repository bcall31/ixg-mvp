import Link from "next/link";
import { getPartnerBySlug } from "@/lib/partners";
import { PartnerHeader } from "@/components/PartnerHeader";

export default async function PartnerHome({
  params,
}: {
  params: Promise<{ partnerSlug: string }>;
}) {
  const { partnerSlug } = await params;
  const partner = getPartnerBySlug(partnerSlug);
  if (!partner) return null;

  return (
    <>
      <PartnerHeader partnerSlug={partnerSlug} appName={partner.app_name} logoUrl={partner.logo_url} />
      <main className="mx-auto max-w-4xl px-4 py-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <h1 className="text-2xl font-bold text-slate-900">
            Welcome to {partner.app_name}
          </h1>
          <p className="mt-2 text-slate-600">
            Your partner-branded molecular insights dashboard. View results, track trends, and explore lifestyle domains commonly studied in relation to your biomarkers.
          </p>
          <p className="mt-4 text-sm text-slate-500">
            For informational and educational purposes only. Not intended to diagnose, treat, cure, or prevent any disease.
          </p>
          <div className="mt-8 flex flex-wrap gap-4">
            <Link
              href={`/p/${partnerSlug}/consent`}
              className="rounded-lg bg-brand px-4 py-2.5 font-medium text-white hover:opacity-90"
            >
              Continue to results
            </Link>
            <Link
              href={`/p/${partnerSlug}/dashboard`}
              className="rounded-lg border border-slate-300 px-4 py-2.5 font-medium text-slate-700 hover:bg-slate-50"
            >
              Skip to dashboard (demo)
            </Link>
          </div>
        </div>
      </main>
    </>
  );
}
