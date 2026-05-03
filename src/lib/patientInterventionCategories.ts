/** Canonical primary intervention categories shown to patients (matches intervention-library.sql ids). */

import type { InterventionItem } from "@/lib/interventions";

export const PATIENT_PRIMARY_INTERVENTION_CATEGORIES = [
  { id: "sleep_circadian", label: "Sleep & Circadian" },
  { id: "stress_regulation", label: "Stress Regulation / Autonomic Practices" },
  { id: "nutrition_patterns", label: "Nutrition Patterns" },
  { id: "hydration_electrolytes", label: "Hydration & Electrolytes" },
  { id: "training_movement", label: "Training Load & Movement" },
  { id: "recovery_tissue", label: "Recovery & Tissue Support" },
  { id: "oxidative_balance", label: "Oxidative Balance / Antioxidant Support (education-only)" },
  { id: "immune_balance", label: "Immune Balance Support (education-only)" },
  { id: "supplement_education", label: "Supplements & Nutrients (education-only, no dosing)" },
  { id: "modalities_services", label: "Modalities & Wellness Services (education-only)" },
  { id: "partner_services", label: "Partner Services (results review, coaching, retest planning)" },
] as const;

export type PatientPrimaryInterventionCategoryId =
  (typeof PATIENT_PRIMARY_INTERVENTION_CATEGORIES)[number]["id"];

/** When `partners.patient_visible_intervention_category_ids` is unset, these categories are OFF by default. */
const DEFAULT_UNCHECKED_IDS = new Set<string>([
  "oxidative_balance",
  "immune_balance",
  "modalities_services",
  "partner_services",
]);

/** Default ON categories for dashboard + patient app when DB column is NULL. */
export const DEFAULT_PROVIDER_SELECTED_PATIENT_INTERVENTION_CATEGORY_IDS =
  PATIENT_PRIMARY_INTERVENTION_CATEGORIES.filter((c) => !DEFAULT_UNCHECKED_IDS.has(c.id)).map(
    (c) => c.id
  ) as PatientPrimaryInterventionCategoryId[];

const PRIMARY_IDS = new Set<string>(PATIENT_PRIMARY_INTERVENTION_CATEGORIES.map((c) => c.id));

export function isPatientPrimaryInterventionCategoryId(id: string): id is PatientPrimaryInterventionCategoryId {
  return PRIMARY_IDS.has(id);
}

export function sanitizePatientInterventionCategoryIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const x of raw) {
    if (typeof x === "string" && PRIMARY_IDS.has(x) && !out.includes(x)) out.push(x);
  }
  return out;
}

export function labelForPatientInterventionCategory(categoryId: string): string {
  const row = PATIENT_PRIMARY_INTERVENTION_CATEGORIES.find((c) => c.id === categoryId);
  return row?.label ?? categoryId;
}

export function buildSpecialInterventionBlocks(
  items: InterventionItem[],
  orderedCategoryIds: string[]
): Array<{ categoryId: string; title: string; items: InterventionItem[] }> {
  const byCat = new Map<string, InterventionItem[]>();
  for (const it of items) {
    const arr = byCat.get(it.category_id) ?? [];
    arr.push(it);
    byCat.set(it.category_id, arr);
  }
  return orderedCategoryIds.map((categoryId) => ({
    categoryId,
    title: labelForPatientInterventionCategory(categoryId),
    items: byCat.get(categoryId) ?? [],
  }));
}
