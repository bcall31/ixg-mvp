/** Patient-facing focus labels for report forms (shared by history + provider views). */
export const REPORT_FOCUS_LABEL_BY_FORM_TYPE: Record<number, string> = {
  1: "Stress & oxidative balance",
  2: "Inflammatory activity",
  3: "Metabolic resilience",
};

export function focusLabelForReportPanel(formType: number, formName: string): string {
  return REPORT_FOCUS_LABEL_BY_FORM_TYPE[formType] ?? formName;
}
