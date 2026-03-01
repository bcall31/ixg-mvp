import { notFound } from "next/navigation";
import { getPartnerBySlug } from "@/lib/partners";
import { hexToRgb } from "@/lib/theme";
import "./partner-theme.css";

export default async function PartnerLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ partnerSlug: string }>;
}) {
  const { partnerSlug } = await params;
  const partner = getPartnerBySlug(partnerSlug);
  if (!partner) notFound();

  const primaryRgb = hexToRgb(partner.primary_color);
  const accentRgb = partner.accent_color ? hexToRgb(partner.accent_color) : primaryRgb;

  return (
    <div
      className="min-h-screen bg-slate-50 text-slate-900"
      style={
        {
          "--partner-primary": primaryRgb,
          "--partner-accent": accentRgb,
        } as React.CSSProperties
      }
    >
      {children}
    </div>
  );
}
