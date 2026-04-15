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

/** Parse and dedupe client-supplied framework labels; rejects unknown entries. */
export function parseInterventionFrameworksList(input: unknown): InterventionFrameworkId[] | null {
  if (input == null) return null;
  if (Array.isArray(input)) {
    const out: InterventionFrameworkId[] = [];
    for (const item of input) {
      if (!isValidInterventionFramework(item)) return null;
      if (!out.includes(item)) out.push(item);
    }
    return out;
  }
  if (typeof input === "string" && input.trim()) {
    return isValidInterventionFramework(input) ? [input] : null;
  }
  return null;
}
