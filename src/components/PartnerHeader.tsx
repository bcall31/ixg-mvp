import Link from "next/link";

interface PartnerHeaderProps {
  partnerSlug: string;
  appName: string;
  logoUrl?: string;
}

export function PartnerHeader({ partnerSlug, appName, logoUrl }: PartnerHeaderProps) {
  return (
    <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4">
        <Link href={`/p/${partnerSlug}`} className="flex items-center gap-2 font-semibold text-slate-800">
          {logoUrl ? (
            <img src={logoUrl} alt="" className="h-8 w-auto" />
          ) : (
            <span className="text-brand">{appName}</span>
          )}
        </Link>
        <nav className="flex items-center gap-4 text-sm">
          <Link href={`/p/${partnerSlug}/dashboard`} className="text-slate-600 hover:text-brand">
            Dashboard
          </Link>
        </nav>
      </div>
    </header>
  );
}
