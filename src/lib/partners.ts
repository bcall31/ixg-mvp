import type { PartnerTheme } from "./types";

/** Resolve partner config by slug (in real app: DB or API) */
export function getPartnerBySlug(slug: string): PartnerTheme | null {
  return PARTNERS[slug] ?? null;
}

const PARTNERS: Record<string, PartnerTheme> = {
  demo: {
    partner_id: "partner_demo_01",
    partner_slug: "demo",
    app_name: "iXG Companion",
    primary_color: "#2563eb",
    accent_color: "#1d4ed8",
    cta_consult_url: "#book-consult",
    cta_retest_url: "#order-retest",
    enabled_modules: ["wlr_metabolic_flexibility", "wlr_systemic_inflammation", "wlr_adipose_inflammation", "wlr_oxidative_metabolic_stress"],
  },
  hydroiv: {
    partner_id: "partner_hydroiv",
    partner_slug: "hydroiv",
    app_name: "HydroIV Wellness Molecular Insights",
    primary_color: "#0d9488",
    accent_color: "#0f766e",
    cta_consult_url: "https://example.com/hydroiv/book",
    cta_retest_url: "https://example.com/hydroiv/retest",
    enabled_modules: undefined,
  },
};
