import { getPartnerBySlug } from "@/lib/partners";
import { PartnerHeader } from "@/components/PartnerHeader";
import { ConsentForm } from "./ConsentForm";

export default async function ConsentPage({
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
      <main className="mx-auto max-w-2xl px-4 py-12">
        <ConsentForm partnerSlug={partnerSlug} />
      </main>
    </>
  );
}
