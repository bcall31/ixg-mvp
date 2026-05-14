/** Catalog keys aligned with docs/v3/Custom Intervention Information Developer Outline (1).txt §6.2 */

export const MODALITY_CATALOG: { key: string; label: string }[] = [
  { key: "lifestyle_guidance", label: "Lifestyle Guidance" },
  { key: "nutrition_guidance", label: "Nutrition Guidance" },
  { key: "fitness_training", label: "Fitness / Training" },
  { key: "recovery_modalities", label: "Recovery Modalities" },
  { key: "sleep_support", label: "Sleep Support" },
  { key: "stress_resilience", label: "Stress Resilience" },
  { key: "supplements", label: "Supplements" },
  { key: "iv_therapy", label: "IV Therapy" },
  { key: "lab_testing", label: "Lab Testing" },
  { key: "coaching", label: "Coaching" },
  { key: "regulated_clinical_care", label: "Regulated Clinical Care" },
  { key: "other", label: "Other" },
];

export const INGREDIENT_TYPES = [
  "vitamin",
  "mineral",
  "amino_acid",
  "botanical",
  "antioxidant",
  "electrolyte",
  "compound",
  "food_or_nutrient",
  "other",
] as const;

export const OFFERING_VISIBILITY = ["provider_only", "draft_context", "patient_visible", "inactive"] as const;
export const OFFERING_STATUS = ["draft", "active", "archived"] as const;

export const UPLOAD_DOCUMENT_TYPES = [
  "service_menu",
  "ingredient_education",
  "patient_education",
  "provider_internal_note",
  "safety_note",
  "pricing_sheet",
  "protocol_reference",
  "other",
] as const;

export const UPLOAD_VISIBILITY = ["provider_only", "ai_context_only", "patient_visible", "inactive"] as const;

export const MAPPING_RELEVANCE = ["primary", "secondary", "related", "avoid"] as const;
