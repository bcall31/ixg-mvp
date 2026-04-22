-- Patient-facing lens copy aligned with docs/v2 Metabolic Adaptation Lens reference + athletic framing.
-- Catalog snapshots use unified_inflammation config_version = 2.0.0 (linked from 2.1.0 tests via unifiedConfigCatalog).

begin;

set local search_path to unified_inflammation, public;

update lenses
set description_md = $_$
**Metabolic Adaptation lens** synthesizes two questions from the same CoreSignals biomarkers:

1. **Fuel preference:** Is metabolism leaning oxidative / flexible vs glycolytic — represented by the LDHA/LDHB ratio context.

2. **Inflammatory load:** Is systemic inflammation elevated in patterns associated with metabolic strain, adipose-associated signaling, or weight-management difficulty — summarized in the inflammatory score.

IL-10 is interpreted as a **contextual modifier**: it can reflect active counter-regulation when raised with other inflammatory signals, or a distinct immune-blunting picture when elevated without those drivers. Educational interpretation only.
$_$
where tenant_id = 'tenant_ixg'
  and config_version = '2.0.0'
  and lens_code = 'weight_loss_metabolic_adaptation';

update lenses
set description_md = $_$
**Athletic performance & recovery** framing for training load and adaptation: emphasizes inflammatory balance, oxidative resilience, mitochondrial efficiency (including lactate-enzyme context), tissue remodeling, and readiness between sessions. Interpretation is educational and complements workload monitoring literature — not a substitute for clinical or coaching evaluation.
$_$
where tenant_id = 'tenant_ixg'
  and config_version = '2.0.0'
  and lens_code = 'athletic_performance';

commit;
