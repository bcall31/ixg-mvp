/**
 * Athletic Performance lens — scoring + profiles per docs/v2/ixg_athletic_performance_framework.pdf
 * (April 2026 developer reference). Server-side only; uses same fold tiers as 2026.04 reference when enabled.
 */

import {
  bandForFoldValue,
  foldBandsForMarker,
  suppressFromScoring,
} from "@/lib/markerReferenceDistribution";

export type AthleticTiming = "under24" | "24-48" | "over48";
export type AthleticAthleteType = "endurance" | "strength" | "crossfit" | "masters" | "contact";
export type AthleticPhase = "base" | "build" | "peak" | "taper" | "competition";
export type AthleticInjury = "healthy" | "injured" | "rts";

export type AthleticContext = {
  timing: AthleticTiming;
  athlete: AthleticAthleteType;
  phase: AthleticPhase;
  injury: AthleticInjury;
};

export const DEFAULT_ATHLETIC_CONTEXT: AthleticContext = {
  timing: "over48",
  athlete: "endurance",
  phase: "base",
  injury: "healthy",
};

export type AthleticRecoveryState =
  | "too_early"
  | "strong_recovery"
  | "partial_recovery"
  | "recovery_impaired"
  | "inconclusive";

export type AthleticMetabolicZone = "flexible" | "mixed" | "glycolytic" | null;
export type AthleticRemodelZone = "building" | "balanced" | "breakdown" | null;

export type AthleticProfileKey =
  | "chronic_overtraining_syndrome"
  | "early_overtraining_warning"
  | "structural_overload_risk"
  | "metabolic_stress_dominance"
  | "optimal_adaptation"
  | "adaptive_monitor_closely";

export type AthleticLensDetailJson = {
  context: AthleticContext;
  readinessScore: number;
  readinessBand: "good" | "monitor" | "reduce" | "rest";
  recoveryState: AthleticRecoveryState;
  remodelRatio: number | null;
  remodelZone: AthleticRemodelZone;
  metabolicLdhbRatio: number | null;
  metabolicZone: AthleticMetabolicZone;
  metabolicStress: boolean;
  profileKey: AthleticProfileKey;
  profileTitle: string;
  profileSubtitle: string;
  openWindowFlag: boolean;
  openWindowMessage?: string;
  neuroinflammatoryBridge: boolean;
  neuroinflammatoryMessage?: string;
  myokineNote?: string;
};

const CATABOLIC: { code: string; weight: number }[] = [
  { code: "TNFA", weight: 20 },
  { code: "IL1B", weight: 18 },
  { code: "NLRP3", weight: 16 },
  { code: "IL18", weight: 14 },
  { code: "TLR4", weight: 12 },
];
const CAT_MAX = 80;

const CONTEXTUAL: { code: string; weight: number }[] = [
  { code: "IL6", weight: 10 },
  { code: "CRP", weight: 10 },
  { code: "IL8", weight: 8 },
];
const CTX_MAX = 28;

const TIER_PCT_CAT = [0, 0.25, 0.6, 1.0] as const;
const TIER_PCT_CTX = [0, 0.15, 0.5, 0.85] as const;

function tierFromFold(markerCode: string, fold: number | undefined, use2026: boolean): 1 | 2 | 3 | 4 {
  if (fold == null || !Number.isFinite(fold)) return 1;
  if (suppressFromScoring(markerCode)) return 1;
  if (use2026) {
    const bands = foldBandsForMarker(markerCode);
    const b = bands ? bandForFoldValue(fold, bands) : null;
    if (!b) return 1;
    if (b.band_id === "tier1_in_range") return 1;
    if (b.band_id === "tier2") return 2;
    if (b.band_id === "tier3") return 3;
    if (b.band_id === "tier4") return 4;
    return 1;
  }
  if (fold <= 1.4) return 1;
  if (fold <= 2.0) return 2;
  if (fold <= 4.0) return 3;
  return 4;
}

function timingFactor(timing: AthleticTiming): number {
  if (timing === "under24") return 0.25;
  if (timing === "24-48") return 0.65;
  return 1.0;
}

function mastersFactor(athlete: AthleticAthleteType): number {
  return athlete === "masters" ? 1.15 : 1.0;
}

function catabolismHigh(values: Map<string, number>, use2026: boolean): boolean {
  for (const code of ["TNFA", "IL1B", "NLRP3"] as const) {
    const t = tierFromFold(code, values.get(code), use2026);
    if (t >= 3) return true;
  }
  return false;
}

function anyTier4CatabolicThree(values: Map<string, number>, use2026: boolean): boolean {
  for (const code of ["TNFA", "IL1B", "NLRP3"] as const) {
    if (tierFromFold(code, values.get(code), use2026) >= 4) return true;
  }
  return false;
}

function il10Up(values: Map<string, number>, use2026: boolean): boolean {
  return tierFromFold("IL10", values.get("IL10"), use2026) >= 2;
}

function cd163Up(values: Map<string, number>, use2026: boolean): boolean {
  return tierFromFold("CD163", values.get("CD163"), use2026) >= 2;
}

function recovImpaired(values: Map<string, number>, use2026: boolean): boolean {
  const il6 = values.get("IL6");
  if (il6 == null || !Number.isFinite(il6)) return false;
  return !il10Up(values, use2026) && !cd163Up(values, use2026) && il6 > 1.4;
}

function readinessBandFromScore(s: number): AthleticLensDetailJson["readinessBand"] {
  if (s >= 75) return "good";
  if (s >= 50) return "monitor";
  if (s >= 30) return "reduce";
  return "rest";
}

function countParsedCatabolic(values: Map<string, number>): number {
  let n = 0;
  for (const { code } of CATABOLIC) {
    const v = values.get(code);
    if (v != null && Number.isFinite(v)) n += 1;
  }
  return n;
}

function neuroBridge(values: Map<string, number>, use2026: boolean): boolean {
  let up = 0;
  for (const code of ["CYCS", "HMOX1", "NLRP3"] as const) {
    if (tierFromFold(code, values.get(code), use2026) >= 2) up += 1;
  }
  return up >= 2;
}

/**
 * Full athletic lens computation from canonical marker fold map + context.
 */
export function computeAthleticLensDetail(
  values: Map<string, number>,
  context: AthleticContext,
  use2026: boolean
): AthleticLensDetailJson {
  const m = mastersFactor(context.athlete);
  const tf = timingFactor(context.timing);

  let catScore = 0;
  for (const { code, weight } of CATABOLIC) {
    const tier = tierFromFold(code, values.get(code), use2026);
    const pct = TIER_PCT_CAT[tier - 1];
    catScore += weight * pct * m;
  }

  let ctxScore = 0;
  for (const { code, weight } of CONTEXTUAL) {
    const tier = tierFromFold(code, values.get(code), use2026);
    const pct = TIER_PCT_CTX[tier - 1];
    ctxScore += weight * pct * tf;
  }

  const burdenPct = Math.min(((catScore + ctxScore) / (CAT_MAX + CTX_MAX)) * 100, 100);
  const rawReadiness = 100 - Math.round(burdenPct);
  const readinessScore =
    context.injury !== "healthy" ? Math.min(rawReadiness + 12, 100) : rawReadiness;

  const i10 = il10Up(values, use2026);
  const c16 = cd163Up(values, use2026);
  const il6 = values.get("IL6");

  let recoveryState: AthleticRecoveryState;
  if (context.timing === "under24") {
    recoveryState = "too_early";
  } else if (i10 && c16) {
    recoveryState = "strong_recovery";
  } else if (i10 || c16) {
    recoveryState = "partial_recovery";
  } else if (il6 != null && il6 > 1.4) {
    recoveryState = "recovery_impaired";
  } else {
    recoveryState = "inconclusive";
  }

  const mmp9 = values.get("MMP9");
  const timp1 = values.get("TIMP1");
  let remodelRatio: number | null = null;
  let remodelZone: AthleticRemodelZone = null;
  if (mmp9 != null && timp1 != null && Number.isFinite(mmp9) && Number.isFinite(timp1) && timp1 > 0) {
    remodelRatio = Math.round((mmp9 / timp1) * 10) / 10;
    if (remodelRatio < 0.8) remodelZone = "building";
    else if (remodelRatio <= 1.5) remodelZone = "balanced";
    else remodelZone = "breakdown";
  }

  const ldha = values.get("LDHA");
  const ldhb = values.get("LDHB");
  let metabolicLdhbRatio: number | null = null;
  let metabolicZone: AthleticMetabolicZone = null;
  if (ldha != null && ldhb != null && Number.isFinite(ldha) && Number.isFinite(ldhb)) {
    if (ldha === 0 && ldhb === 0) {
      metabolicLdhbRatio = null;
    } else if (ldhb === 0 && ldha > 0) {
      metabolicLdhbRatio = 9.9;
      metabolicZone = "glycolytic";
    } else {
      metabolicLdhbRatio = Math.round((ldha / ldhb) * 10) / 10;
      if (metabolicLdhbRatio <= 1.0) metabolicZone = "flexible";
      else if (metabolicLdhbRatio <= 2.5) metabolicZone = "mixed";
      else metabolicZone = "glycolytic";
    }
  }
  const metabolicStress = metabolicLdhbRatio != null && metabolicLdhbRatio > 2.5;

  const catHigh = catabolismHigh(values, use2026);
  const recImp = recovImpaired(values, use2026);
  const t4 = anyTier4CatabolicThree(values, use2026);
  const remodelOverload =
    remodelRatio != null && remodelRatio > 1.8 && context.injury === "healthy";

  let profileKey: AthleticProfileKey = "adaptive_monitor_closely";
  let profileTitle = "Adaptive — Monitor closely";
  let profileSubtitle =
    "Training load is being managed but recovery margin is limited. Monitor closely.";

  if (catHigh && context.timing === "over48" && recImp && t4) {
    profileKey = "chronic_overtraining_syndrome";
    profileTitle = "Chronic overtraining pattern";
    profileSubtitle = "Severely dysregulated inflammatory profile at rest. Extended recovery and clinical review are priorities.";
  } else if (catHigh && context.timing === "over48" && recImp) {
    profileKey = "early_overtraining_warning";
    profileTitle = "Early overtraining warning";
    profileSubtitle = "Inflammation is outpacing recovery at rest. Reduce load and prioritize recovery.";
  } else if (remodelOverload) {
    profileKey = "structural_overload_risk";
    profileTitle = "Structural overload risk";
    profileSubtitle = "Tissue breakdown may exceed repair. Connective tissue load warrants caution.";
  } else if (metabolicStress && readinessScore < 55) {
    profileKey = "metabolic_stress_dominance";
    profileTitle = "Metabolic stress dominance";
    profileSubtitle = "Glycolytic bias with lower readiness. Aerobic base and fueling may need attention.";
  } else if (readinessScore >= 72 && (i10 || c16)) {
    profileKey = "optimal_adaptation";
    profileTitle = "Optimal adaptation";
    profileSubtitle = "Recovery signals look supportive for the current training load.";
  }

  const openWindowFlag =
    readinessScore >= 65 &&
    !i10 &&
    !c16 &&
    !catHigh &&
    context.timing === "under24" &&
    countParsedCatabolic(values) >= 3;

  const neuroinflammatoryBridge = context.athlete === "contact" && neuroBridge(values, use2026);

  let myokineNote: string | undefined;
  if (
    context.athlete === "endurance" &&
    context.timing === "under24" &&
    il6 != null &&
    tierFromFold("IL6", il6, use2026) >= 2
  ) {
    myokineNote =
      "IL-6 can rise as a muscle-derived signal after prolonged endurance work; within 24h this may reflect normal myokine release rather than systemic inflammation.";
  }

  return {
    context,
    readinessScore,
    readinessBand: readinessBandFromScore(readinessScore),
    recoveryState,
    remodelRatio,
    remodelZone,
    metabolicLdhbRatio,
    metabolicZone,
    metabolicStress,
    profileKey,
    profileTitle,
    profileSubtitle,
    openWindowFlag,
    openWindowMessage: openWindowFlag
      ? "Open window: markers suggest post-exercise immunosuppression. Infection risk may be elevated for 24–72h — prioritize sleep, nutrition, and avoid unnecessary exposure to illness."
      : undefined,
    neuroinflammatoryBridge,
    neuroinflammatoryMessage: neuroinflammatoryBridge
      ? "Contact-sport context: patterns in stress-oxidative markers may warrant review with your clinician and comparison to the Chronic Stress / Trauma lens for neuroimmune education."
      : undefined,
    myokineNote,
  };
}

export function parseAthleticContext(raw: unknown): AthleticContext {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_ATHLETIC_CONTEXT };
  const o = raw as Record<string, unknown>;
  const timing = o.timing === "under24" || o.timing === "24-48" || o.timing === "over48" ? o.timing : "over48";
  const athlete =
    o.athlete === "endurance" ||
    o.athlete === "strength" ||
    o.athlete === "crossfit" ||
    o.athlete === "masters" ||
    o.athlete === "contact"
      ? o.athlete
      : "endurance";
  const phase =
    o.phase === "base" ||
    o.phase === "build" ||
    o.phase === "peak" ||
    o.phase === "taper" ||
    o.phase === "competition"
      ? o.phase
      : "base";
  const injury =
    o.injury === "healthy" || o.injury === "injured" || o.injury === "rts" ? o.injury : "healthy";
  return { timing, athlete, phase, injury };
}
