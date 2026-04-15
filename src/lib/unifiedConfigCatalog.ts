/**
 * Catalog rows (biomarkers, domains, lenses, signal_patterns, domain_modules, …) are keyed by
 * `config_version`. Reference-distribution-only bumps (e.g. 2.1.0) reuse the prior catalog
 * snapshot until a full config copy is published.
 */
export function catalogConfigVersionForUnifiedConfig(configVersion: string): string {
  if (configVersion === "2.1.0") return "2.0.0";
  return configVersion;
}
