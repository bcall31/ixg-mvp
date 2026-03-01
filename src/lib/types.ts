/** Canonical results JSON types (iXG PWA contract) */

export type ScoreStatus = "ok" | "flag_high" | "flag_low";
export type Directionality = "higher_worse" | "lower_worse" | "neutral";

export interface ResultScore {
  id: string;
  label: string;
  value: number;
  unit_type: "score_0_100" | "z_score" | "percentile";
  status: ScoreStatus;
  directionality: Directionality;
  delta_vs_prior?: number;
  reference?: string;
  display: {
    badge?: string;
    severity?: "in_range" | "mild" | "elevated" | "high";
  };
}

export interface ResultMarker {
  id: string;
  label: string;
  value: number;
  unit?: string;
  reference_range?: string;
  notes?: string;
}

export interface ResultModule {
  module_id: string;
  score_id: string;
  marker_ids: string[];
  content: {
    title: string;
    /** Short one-line observation for dashboard cards (e.g. "Moderate inflammatory activity noted.") */
    summary?: string;
    body_md: string;
    lifestyle_domains: string[];
    /** Optional recommendation bullets per domain for dashboard (e.g. Sleep Consistency: ["Aim for 7-9 hours"]) */
    recommendations?: Record<string, string[]>;
    citations?: string[];
  };
}

export interface DeltaSummary {
  prior_test_id?: string;
  prior_collection_date?: string;
  score_deltas: { score_id: string; delta: number; direction: "improved" | "stable" | "worsened" }[];
  summary_md?: string;
}

export interface ResultCTA {
  id: string;
  label: string;
  url: string;
  tracking_tag?: string;
  type: "primary" | "secondary";
}

export interface CanonicalResult {
  result_id: string;
  created_at_utc: string;
  partner: {
    partner_id: string;
    partner_slug: string;
    app_name?: string;
    logo_url?: string;
  };
  user: {
    user_id: string;
    partner_user_id?: string;
    locale?: string;
  };
  test: {
    test_id: string;
    panel_type: "WLR" | "APX" | "TAI";
    collection_date: string;
    report_date: string;
    lab_info?: string;
    source?: "lims" | "pdf";
  };
  compliance: {
    intended_use_md: string;
    disclaimer_md: string;
    interpretation_tier: "education_only" | "provider_discussion_prompt";
    blocked_topics: string[];
  };
  delta_summary?: DeltaSummary;
  scores: ResultScore[];
  markers: ResultMarker[];
  modules: ResultModule[];
  ctas: ResultCTA[];
}

export interface PartnerTheme {
  partner_id: string; // UUID or legacy string id
  partner_slug: string;
  app_name: string;
  logo_url?: string;
  primary_color: string;
  accent_color?: string;
  cta_consult_url?: string;
  cta_retest_url?: string;
  enabled_modules?: string[];
}

/** User roles: Patient (end user), Provider (coach/clinic staff), Admin (partner admin) */
export type AppRole = "patient" | "provider" | "admin";

export interface Profile {
  id: string;
  role: AppRole;
  partner_id: string | null;
  full_name: string | null;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}
