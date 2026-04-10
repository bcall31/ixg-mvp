/** Domains passed to the optimization-plan AI draft to steer intervention emphasis. */
export const INTERVENTION_FRAMEWORK_OPTIONS = [
  "Inflammation & Immune",
  "Metabolic & Weight Optimization",
  "Hormonal & Endocrine",
  "Neurological & Cognitive",
  "Gut Health & Microbiome",
  "Cardiovascular Health",
  "Performance & Recovery",
  "Longevity & Preventative Health",
  "IV Therapy & Nutrient Delivery",
  "Pharmaceutical & Clinical Care",
  "Lifestyle & Behavioral",
] as const;

export type InterventionFrameworkId = (typeof INTERVENTION_FRAMEWORK_OPTIONS)[number];

const SET = new Set<string>(INTERVENTION_FRAMEWORK_OPTIONS);

export function isValidInterventionFramework(value: unknown): value is InterventionFrameworkId {
  return typeof value === "string" && SET.has(value);
}
