# Intervention Library — Database Schema (DB-style)

This schema implements the **Intervention Library + Scoring Rubric PWA v1.0 MVP** using database tables instead of a single JSON config. It supports:

1. **Reference data**: range definitions, score bands, intervention taxonomy (categories/subcategories), band→intervention rules, panel/module mapping.
2. **Editable content**: admin-managed intervention items (label, bullets, disclaimer) per category/subcategory and optionally per partner.
3. **Multi-tenant**: global reference data; intervention content and optional partner overrides via `partner_id`.

---

## Table overview

| Layer | Tables | Purpose |
|-------|--------|--------|
| **Ranges & scoring** | `range_types`, `range_bands`, `score_bands` | Marker-level bands (fold change, ratio), severity points, and app 0–100 bands |
| **Taxonomy** | `intervention_categories`, `intervention_subcategories` | 11 categories + subcategories from the PDF |
| **Progressive disclosure** | `band_intervention_rules`, `band_rule_categories` | Which categories to show per score band (s_in_range, s_mild, s_elevated, s_high) |
| **Panel/modules** | `panel_modules`, `panel_module_domains` | APX/TAI/WLR modules, markers, and primary intervention domains per module |
| **Editable content** | `interventions` | Admin-authored intervention items (bullets, disclaimer) linked to category/subcategory |
| **Optional config** | `intervention_config` | Content templates, CTA defaults, UI rules (key/value or JSONB) |

---

## 1. Range definitions (marker-level bands)

Used to classify raw marker values (fold change or LDHA:LDHB ratio) into bands and severity points.

### `range_types`

Defines each numeric range type (e.g. fold_change, ratio_ldha_ldhb).

| Column | Type | Notes |
|--------|------|--------|
| `id` | TEXT PK | e.g. `fold_change`, `ratio_ldha_ldhb` |
| `label` | TEXT | e.g. "Fold change (0–1.4 ref)", "LDHA:LDHB ratio" |
| `unit_type` | TEXT | e.g. `fold_change`, `ratio` |
| `reference_low` | NUMERIC | 0.0 (fold), 0.1 (ratio) |
| `reference_high` | NUMERIC | 1.4 (fold), 1.2 (ratio) |
| `created_at` | TIMESTAMPTZ | |
| `updated_at` | TIMESTAMPTZ | |

### `range_bands`

One row per band within a range type (In Range, Mild, Moderate, High). Bounds can be inclusive or exclusive to match PDF.

| Column | Type | Notes |
|--------|------|--------|
| `id` | UUID PK | |
| `range_type_id` | TEXT FK → range_types(id) | |
| `band_id` | TEXT | e.g. `fc_in_range`, `fc_mild`, `ratio_mild` |
| `label` | TEXT | "In Range", "Mild Elevation", etc. |
| `low_inclusive` | NUMERIC | NULL if using exclusive |
| `high_inclusive` | NUMERIC | NULL if using exclusive |
| `low_exclusive` | NUMERIC | NULL if using inclusive |
| `high_exclusive` | NUMERIC | NULL if using inclusive |
| `meaning_md` | TEXT | Short explanation for UI |
| `severity_points` | SMALLINT | 0–3 for scoring (0 = in range, 3 = high) |
| `sort_order` | INT | Display/order |
| `created_at` / `updated_at` | TIMESTAMPTZ | |

**Unique:** `(range_type_id, band_id)`.

---

## 2. Normalized score bands (0–100)

App-facing bands derived from module scores.

### `score_bands`

| Column | Type | Notes |
|--------|------|--------|
| `id` | TEXT PK | `s_in_range`, `s_mild`, `s_elevated`, `s_high` |
| `label` | TEXT | "In Range / Low Signal", "Mild Elevation", etc. |
| `low_inclusive` | INT | 0, 25, 50, 75 |
| `high_inclusive` | INT | 24, 49, 74, 100 |
| `ui_badge` | TEXT | "In Range", "Mild", "Elevated", "High" |
| `meaning_md` | TEXT | Copy for UI |
| `sort_order` | INT | |
| `created_at` / `updated_at` | TIMESTAMPTZ | |

---

## 3. Intervention taxonomy (categories + subcategories)

### `intervention_categories`

11 top-level categories from the PDF.

| Column | Type | Notes |
|--------|------|--------|
| `id` | TEXT PK | e.g. `sleep_circadian`, `stress_regulation`, `nutrition_patterns`, `hydration_electrolytes`, `training_movement`, `recovery_tissue`, `oxidative_balance`, `immune_balance`, `supplement_education`, `modalities_services`, `partner_services` |
| `label` | TEXT | "Sleep & Circadian", etc. |
| `allowed_in_v1` | BOOLEAN | Default true |
| `requires_modalities_disclaimer` | BOOLEAN | True for supplement_education, modalities_services |
| `sort_order` | INT | |
| `created_at` / `updated_at` | TIMESTAMPTZ | |

### `intervention_subcategories`

Subcategories under each category.

| Column | Type | Notes |
|--------|------|--------|
| `id` | UUID PK | |
| `category_id` | TEXT FK → intervention_categories(id) | |
| `sub_id` | TEXT | e.g. `sleep_schedule`, `paced_breathing`, `protein_adequacy` |
| `label` | TEXT | "Sleep schedule consistency", etc. |
| `sort_order` | INT | |
| `created_at` / `updated_at` | TIMESTAMPTZ | |

**Unique:** `(category_id, sub_id)`.

---

## 4. Band → intervention rules (progressive disclosure)

Which categories to show at each score band, and CTA/modality/supplement rules.

### `band_intervention_rules`

One row per score band.

| Column | Type | Notes |
|--------|------|--------|
| `id` | UUID PK | |
| `score_band_id` | TEXT FK → score_bands(id) | s_in_range, s_mild, s_elevated, s_high |
| `max_categories_to_show` | INT | 2, 3, 5, 6 per PDF |
| `include_modalities` | TEXT | `false`, `optional_section`, `true` (or BOOLEAN + enum) |
| `include_supplements` | TEXT | `false`, `education_only_limited`, `education_only` |
| `cta_strength` | TEXT | `light`, `medium`, `strong` |
| `created_at` / `updated_at` | TIMESTAMPTZ | |

**Unique:** `score_band_id` (one rule per band).

### `band_rule_categories`

Ordered list of categories to show for each band (priority order).

| Column | Type | Notes |
|--------|------|--------|
| `id` | UUID PK | |
| `band_rule_id` | UUID FK → band_intervention_rules(id) | |
| `category_id` | TEXT FK → intervention_categories(id) | |
| `sort_order` | INT | 1 = first priority |
| `created_at` / `updated_at` | TIMESTAMPTZ | |

**Unique:** `(band_rule_id, category_id)`.

---

## 5. Panel / module mapping

Maps panels (APX, TAI, WLR) to modules, markers, and primary intervention domains.

### `panel_modules`

One row per module (e.g. apx_inflammatory_control, wlr_metabolic_flexibility).

| Column | Type | Notes |
|--------|------|--------|
| `id` | UUID PK | |
| `panel_type` | TEXT | `APX`, `TAI`, `WLR` (match tests.panel_type) |
| `module_id` | TEXT | e.g. `apx_inflammatory_control`, `wlr_metabolic_flexibility` |
| `label` | TEXT | "Inflammatory Control (Education-Only)", etc. |
| `range_type_id` | TEXT FK → range_types(id) | fold_change or ratio_ldha_ldhb |
| `marker_ids` | JSONB | Array of marker IDs, e.g. `["IL6","TNFA","CRP"]` |
| `notes_md` | TEXT | Optional |
| `sort_order` | INT | |
| `created_at` / `updated_at` | TIMESTAMPTZ | |

**Unique:** `(panel_type, module_id)`.

### `panel_module_domains`

Primary intervention domains per module (order = priority for that module).

| Column | Type | Notes |
|--------|------|--------|
| `id` | UUID PK | |
| `panel_module_id` | UUID FK → panel_modules(id) | |
| `category_id` | TEXT FK → intervention_categories(id) | |
| `sort_order` | INT | |
| `created_at` / `updated_at` | TIMESTAMPTZ | |

**Unique:** `(panel_module_id, category_id)`.

---

## 6. Editable intervention content (admin-managed)

Actual copy shown in the app: label, bullets, disclaimer. Stored per category/subcategory and optionally per partner.

### `interventions`

| Column | Type | Notes |
|--------|------|--------|
| `id` | UUID PK | |
| `partner_id` | UUID FK → partners(id) NULLABLE | NULL = global (all partners); set = partner override |
| `category_id` | TEXT FK → intervention_categories(id) | |
| `subcategory_id` | UUID FK → intervention_subcategories(id) NULLABLE | Optional: tie to a specific subcategory |
| `label` | TEXT | Optional override; can fall back to subcategory label |
| `bullets` | JSONB | Array of strings, e.g. `["Aim for 7–9 hours.", "Consistent sleep/wake window."]` |
| `disclaimer_md` | TEXT NULLABLE | Per-item disclaimer |
| `is_active` | BOOLEAN | Default true; soft delete |
| `sort_order` | INT | Order within category (and subcategory if set) |
| `created_at` / `updated_at` | TIMESTAMPTZ | |

**Indexes:** `(partner_id, category_id)`, `(category_id, subcategory_id)`, `(is_active)`.

**Usage:** For a given (partner, category, optional subcategory), the app selects active interventions ordered by sort_order. If no partner-specific row exists, use global (`partner_id IS NULL`).

---

## 7. Optional: content templates and UI rules

Small key/value or JSONB store for copy that rarely changes and isn’t per-intervention.

### `intervention_config`

| Column | Type | Notes |
|--------|------|--------|
| `id` | UUID PK | |
| `partner_id` | UUID FK → partners(id) NULLABLE | NULL = global default |
| `config_key` | TEXT | e.g. `content_templates`, `cta_defaults`, `ui_rules`, `global_disclaimer_md` |
| `config_value` | JSONB | Nested object per PDF (e.g. module_observed_pattern_md, trend_note_md, cta_strength_to_display) |
| `created_at` / `updated_at` | TIMESTAMPTZ | |

**Unique:** `(partner_id, config_key)` (one row per key per partner; partner_id NULL = global).

Alternatively, use a single row per partner with one JSONB column that holds the whole PDF “content_templates + cta_defaults + ui_rules” blob if you prefer minimal tables.

---

## 8. Relationships summary

```
range_types
  └── range_bands (range_type_id)
  └── panel_modules (range_type_id)

score_bands
  └── band_intervention_rules (score_band_id)
        └── band_rule_categories (band_rule_id) → intervention_categories

intervention_categories
  └── intervention_subcategories (category_id)
  └── band_rule_categories (category_id)
  └── panel_module_domains (category_id)
  └── interventions (category_id)

panel_modules
  └── panel_module_domains (panel_module_id)

partners
  └── interventions (partner_id)
  └── intervention_config (partner_id)  [optional]

intervention_subcategories
  └── interventions (subcategory_id)
```

---

## 9. Seeding

- **range_types**, **range_bands**: Seed from PDF `range_definitions` (fold_change + ratio_ldha_ldhb).
- **score_bands**: Seed s_in_range, s_mild, s_elevated, s_high from `normalized_score_bands_0_100`.
- **intervention_categories**, **intervention_subcategories**: Seed from PDF `intervention_taxonomy.categories`.
- **band_intervention_rules** + **band_rule_categories**: Seed from PDF `band_to_interventions_map`.
- **panel_modules** + **panel_module_domains**: Seed from PDF `panel_module_map`.
- **interventions**: Start empty or with a few global defaults; admins add/edit via UI.
- **intervention_config**: Optional seed for `content_templates`, `cta_defaults`, `ui_rules` (global partner_id NULL).

---

## 10. RLS (high level)

- **Reference tables** (range_types, range_bands, score_bands, intervention_categories, intervention_subcategories, band_intervention_rules, band_rule_categories, panel_modules, panel_module_domains): `SELECT` for authenticated (or service role). Writes only via migrations or admin-only API.
- **interventions**: Admins (and optionally providers for their partner) can SELECT/INSERT/UPDATE/DELETE for their scope; patients never write. Patients see content only via app logic that reads interventions (e.g. server-side or server API).
- **intervention_config**: Same as interventions if used; otherwise read-only for app, write by admin.

---

## 11. Scoring (application logic)

Not stored in DB; computed at runtime:

1. For a module, get marker values and `range_type_id` from `panel_modules`.
2. For each marker, use `range_bands` to get band and `severity_points`; sum points.
3. `module_score_0_100 = round(100 * sum_points / (marker_count * 3))`.
4. Look up `score_bands` to get band_id (s_in_range … s_high).
5. Load `band_intervention_rules` + `band_rule_categories` for that band; optionally filter by `panel_module_domains` for the current module to prioritize domains.
6. For each chosen category (and subcategories), load `interventions` (partner + global) and render bullets + disclaimer.

This keeps the schema focused on reference and content; scoring stays in code.
