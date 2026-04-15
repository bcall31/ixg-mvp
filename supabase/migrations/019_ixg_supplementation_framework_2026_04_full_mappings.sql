-- April 2026 supplementation framework: full marker ↔ compound graph from ixg_supplementation_framework.pdf (developer reference).
-- Canonical marker_code values match unified inflammation / marker_reference_ranges (IL6, TNFA, IL1B, …).

-- ---------------------------------------------------------------------------
-- New compounds (oral + IV) + refresh summaries / evidence defaults where PDF updates intent
-- ---------------------------------------------------------------------------
insert into public.intervention_compounds (
  compound_code, label, modality, category_code, default_evidence_grade,
  mechanism_summary, education_only, reference_codes
) values
  (
    'resveratrol',
    'Resveratrol',
    'oral',
    'anti_inflammatory_core',
    'moderate',
    'Sirt1 / NF-κB–linked anti-inflammatory signaling; polyphenol education context (see framework reference list).',
    true,
    '["6"]'::jsonb
  ),
  (
    'probiotics_gut_microbiome',
    'Probiotics / gut microbiome support',
    'oral',
    'gut_immune_axis',
    'moderate',
    'Gut barrier and LPS / TLR4–linked inflammation education; not a substitute for clinical care.',
    true,
    '["RA6"]'::jsonb
  ),
  (
    'green_tea_egcg',
    'Green tea catechins (EGCG)',
    'oral',
    'polyphenol',
    'moderate',
    'EGCG–COX-2 / NF-κB–linked anti-inflammatory effects (systematic review context in framework).',
    true,
    '["A13"]'::jsonb
  ),
  (
    'magnesium_glycinate',
    'Magnesium (glycinate or threonate)',
    'oral',
    'micronutrient',
    'moderate',
    'RCT meta-analysis context for inflammatory markers; discuss form and dosing with a clinician.',
    true,
    '["A43"]'::jsonb
  ),
  (
    'nad_precursor_nr_nmn',
    'NAD+ precursor (NR or NMN)',
    'oral',
    'mitochondrial_support',
    'emerging',
    'Emerging pilot data for mitochondrial stress / inflammasome education; not a treatment claim.',
    true,
    '["A47"]'::jsonb
  ),
  (
    'coq10',
    'Coenzyme Q10 (CoQ10)',
    'oral',
    'oxidative_metabolic_support',
    'moderate',
    'Mitochondrial electron transport support; educational context for LDH / metabolic markers.',
    true,
    '["R33"]'::jsonb
  ),
  (
    'curcumin_quercetin_polyphenol',
    'Curcumin / quercetin (polyphenol blend)',
    'oral',
    'polyphenol',
    'moderate',
    'Polyphenol blend discussed for LDH / exercise recovery contexts in framework references.',
    true,
    '["R28"]'::jsonb
  )
on conflict (compound_code) do update set
  label = excluded.label,
  modality = excluded.modality,
  category_code = excluded.category_code,
  default_evidence_grade = excluded.default_evidence_grade,
  mechanism_summary = excluded.mechanism_summary,
  reference_codes = excluded.reference_codes,
  updated_at = now();

-- Align defaults with April 2026 PDF where stronger human evidence is cited for the master compound
update public.intervention_compounds
set
  default_evidence_grade = 'strong',
  mechanism_summary = 'Potent dietary Nrf2 activator inducing HMOX1 (HO-1); framework cites strong mechanistic + clinical Nrf2 pathway context.',
  reference_codes = '["23"]'::jsonb,
  updated_at = now()
where compound_code = 'sulforaphane';

update public.intervention_compounds
set
  default_evidence_grade = 'moderate',
  mechanism_summary = 'Thiamine-containing B-vitamin IV support for LDH / aerobic metabolism education (framework).',
  reference_codes = '["R35"]'::jsonb,
  updated_at = now()
where compound_code = 'iv_b_vitamin_complex';

-- ---------------------------------------------------------------------------
-- compound_marker_mappings: full replace-style upsert (per compound, marker, modality)
-- ---------------------------------------------------------------------------
insert into public.compound_marker_mappings (
  compound_code, marker_code, evidence_grade, modality, mechanism_clinical_basis,
  supports_marker_card, supports_top5, rank_weight, aggregation_score_formula, reference_codes
) values
  -- IL6
  ('iv_vitamin_c', 'IL6', 'strong', 'iv', 'High-dose IV ascorbate: clinical series and meta-analyses report reduced IL-6 among inflammatory markers.', true, true, 92, 'marker_severity_points * evidence_weight * modality_match', '["A21","A27"]'::jsonb),
  ('iv_nac', 'IL6', 'moderate', 'iv', 'NAC meta-analysis: IL-6 reduction (WMD −0.43 pg/mL) and NF-κB–linked pathways; IV improves systemic delivery.', true, true, 84, 'marker_severity_points * evidence_weight * modality_match', '["A3"]'::jsonb),
  ('curcumin', 'IL6', 'strong', 'oral', 'Umbrella meta-analysis of RCTs: significant IL-6 reductions across populations.', true, true, 90, 'marker_severity_points * evidence_weight * modality_match', '["1"]'::jsonb),
  ('omega3_epa_dha', 'IL6', 'strong', 'oral', 'Umbrella meta-analysis (73 trials): consistent IL-6 reduction (EPA/DHA).', true, true, 91, 'marker_severity_points * evidence_weight * modality_match', '["3","16","17"]'::jsonb),
  ('alpha_lipoic_acid', 'IL6', 'strong', 'oral', 'Meta-analysis: significant IL-6 reduction (WMD −3.02 pg/mL) via NF-κB pathway suppression.', true, true, 88, 'marker_severity_points * evidence_weight * modality_match', '["A12"]'::jsonb),
  ('resveratrol', 'IL6', 'moderate', 'oral', 'Sirt1 / NF-κB pathways; IL-6 reductions in clinical and preclinical research contexts.', true, true, 72, 'marker_severity_points * evidence_weight * modality_match', '["6"]'::jsonb),
  ('zinc', 'IL6', 'strong', 'oral', 'Meta-analysis: zinc lowered IL-6 (SMD −0.76) with consistent anti-inflammatory signals.', true, true, 86, 'marker_severity_points * evidence_weight * modality_match', '["A5"]'::jsonb),
  ('magnesium_glycinate', 'IL6', 'moderate', 'oral', 'RCT meta-analysis: magnesium lowers inflammatory markers (indirect IL-6 context per framework).', true, true, 58, 'marker_severity_points * evidence_weight * modality_match', '["A43"]'::jsonb),

  -- TNFA
  ('iv_vitamin_c', 'TNFA', 'strong', 'iv', 'High-dose IV vitamin C reduced TNF-α alongside other cytokines in clinical research series.', true, true, 91, 'marker_severity_points * evidence_weight * modality_match', '["A21"]'::jsonb),
  ('iv_nac', 'TNFA', 'moderate', 'iv', 'NAC meta-analysis: TNF-α attenuation via NF-κB inhibition; IV delivery improves availability.', true, true, 82, 'marker_severity_points * evidence_weight * modality_match', '["A3"]'::jsonb),
  ('resveratrol', 'TNFA', 'strong', 'oral', 'Sirt1 activation: significant TNF-α reductions in RCTs and meta-analyses.', true, true, 87, 'marker_severity_points * evidence_weight * modality_match', '["6"]'::jsonb),
  ('curcumin', 'TNFA', 'strong', 'oral', 'Umbrella meta-analysis: significant TNF-α reduction across contexts.', true, true, 89, 'marker_severity_points * evidence_weight * modality_match', '["A34"]'::jsonb),
  ('omega3_epa_dha', 'TNFA', 'strong', 'oral', 'Omega-3 umbrella meta-analysis (68 RCTs): TNF-α reduction via arachidonic acid pathway competition.', true, true, 90, 'marker_severity_points * evidence_weight * modality_match', '["3","16"]'::jsonb),
  ('alpha_lipoic_acid', 'TNFA', 'strong', 'oral', 'Meta-analysis: ALA reduces TNF-α (WMD −1.71 pg/mL) and IL-6 via NF-κB suppression.', true, true, 88, 'marker_severity_points * evidence_weight * modality_match', '["A12"]'::jsonb),
  ('zinc', 'TNFA', 'strong', 'oral', 'Zinc meta-analysis: significant TNF-α reductions alongside CRP (NF-κB/A20 pathway).', true, true, 85, 'marker_severity_points * evidence_weight * modality_match', '["A5"]'::jsonb),
  ('magnesium_glycinate', 'TNFA', 'moderate', 'oral', 'Magnesium RCT meta-analysis: lower inflammatory markers (framework indirect TNF-α context).', true, true, 56, 'marker_severity_points * evidence_weight * modality_match', '["A43"]'::jsonb),

  -- IL1B
  ('iv_vitamin_c', 'IL1B', 'moderate', 'iv', 'Inhibits NF-κB pathway, attenuating IL-1β production in clinical and preclinical studies.', true, true, 80, 'marker_severity_points * evidence_weight * modality_match', '["A21"]'::jsonb),
  ('iv_nac', 'IL1B', 'moderate', 'iv', 'Reduces oxidative stress and NF-κB activation driving IL-1β; meta-analysis CRP/IL-6 context.', true, true, 78, 'marker_severity_points * evidence_weight * modality_match', '["A3"]'::jsonb),
  ('curcumin', 'IL1B', 'strong', 'oral', 'Polyphenol inhibits IL-1β–induced NF-κB inflammation (human chondrocyte and broader RCT context).', true, true, 88, 'marker_severity_points * evidence_weight * modality_match', '["37"]'::jsonb),
  ('resveratrol', 'IL1B', 'strong', 'oral', 'Combined polyphenol evidence with curcumin for IL-1β / NF-κB (framework).', true, true, 84, 'marker_severity_points * evidence_weight * modality_match', '["37"]'::jsonb),
  ('omega3_epa_dha', 'IL1B', 'moderate', 'oral', 'EPA/DHA: NLRP3 inflammasome / cytokine education (GPR120/GPR40 context).', true, true, 82, 'marker_severity_points * evidence_weight * modality_match', '["A18"]'::jsonb),
  ('vitamin_d3', 'IL1B', 'moderate', 'oral', 'VDR-mediated NF-κB suppression; RCT context in severe infection / inflammation education.', true, true, 76, 'marker_severity_points * evidence_weight * modality_match', '["A24"]'::jsonb),
  ('zinc', 'IL1B', 'strong', 'oral', 'Placebo-controlled RCT: reduced IL-1β via NLRP3 / caspase-1 downregulation.', true, true, 87, 'marker_severity_points * evidence_weight * modality_match', '["A5","A11"]'::jsonb),

  -- IL8
  ('iv_vitamin_c', 'IL8', 'strong', 'iv', 'Clinical research series: reduced IL-8 (CXCL8) alongside other pro-inflammatory cytokines.', true, true, 90, 'marker_severity_points * evidence_weight * modality_match', '["A21"]'::jsonb),
  ('iv_omega3_lipid_emulsion', 'IL8', 'moderate', 'iv', 'Parenteral omega-3 emulsions reduce IL-8 via COX/LOX competition.', true, true, 78, 'marker_severity_points * evidence_weight * modality_match', '["A4"]'::jsonb),
  ('omega3_epa_dha', 'IL8', 'strong', 'oral', 'EPA/DHA reduces IL-8 through arachidonic acid–derived eicosanoid pathways.', true, true, 88, 'marker_severity_points * evidence_weight * modality_match', '["RA31","3"]'::jsonb),
  ('curcumin', 'IL8', 'moderate', 'oral', 'Inhibits NF-κB–driven IL-8 transcription (emerging clinical context).', true, true, 72, 'marker_severity_points * evidence_weight * modality_match', '["A23"]'::jsonb),
  ('zinc', 'IL8', 'moderate', 'oral', 'NF-κB/A20 pathway modulation; reduced IL-8 chemokine production in placebo-controlled work.', true, true, 70, 'marker_severity_points * evidence_weight * modality_match', '["A5","A11"]'::jsonb),

  -- IL10
  ('iv_vitamin_c', 'IL10', 'moderate', 'iv', 'High-dose vitamin C modulates oxidative and inflammatory pathways; cytokine balance education.', true, true, 68, 'marker_severity_points * evidence_weight * modality_match', '["A27"]'::jsonb),
  ('omega3_epa_dha', 'IL10', 'moderate', 'oral', 'May enhance IL-10 via M2 macrophage polarization (marine omega-3 context).', true, true, 72, 'marker_severity_points * evidence_weight * modality_match', '["16","A4"]'::jsonb),
  ('probiotics_gut_microbiome', 'IL10', 'moderate', 'oral', 'Gut microbiome modulation supports IL-10 and reduces endotoxin-driven inflammation.', true, true, 70, 'marker_severity_points * evidence_weight * modality_match', '["RA6"]'::jsonb),

  -- IL17
  ('vitamin_d3', 'IL17', 'moderate', 'oral', 'VDR signaling modulates Th17/Treg balance; immune-modulatory education.', true, true, 74, 'marker_severity_points * evidence_weight * modality_match', '["A24"]'::jsonb),
  ('omega3_epa_dha', 'IL17', 'moderate', 'oral', 'EPA/DHA shifts immune balance away from Th17 (IL-17 transcription context).', true, true, 72, 'marker_severity_points * evidence_weight * modality_match', '["16"]'::jsonb),
  ('curcumin', 'IL17', 'moderate', 'oral', 'STAT3/RORγt pathway suppression in preclinical studies (education-only).', true, true, 68, 'marker_severity_points * evidence_weight * modality_match', '["A23"]'::jsonb),

  -- IL18
  ('nad_precursor_nr_nmn', 'IL18', 'emerging', 'oral', 'Pilot data: potential IL-18 reduction; mitochondrial / inflammasome education; emerging tier.', true, true, 45, 'marker_severity_points * evidence_weight * modality_match', '["A47"]'::jsonb),
  ('omega3_epa_dha', 'IL18', 'moderate', 'oral', 'EPA/DHA abolish NLRP3 inflammasome activation (GPR120/GPR40) reducing IL-18 processing.', true, true, 80, 'marker_severity_points * evidence_weight * modality_match', '["A18"]'::jsonb),
  ('alpha_lipoic_acid', 'IL18', 'moderate', 'oral', 'Mitochondrial antioxidant; attenuates NLRP3-driven IL-18 release in education context.', true, true, 72, 'marker_severity_points * evidence_weight * modality_match', '["A12"]'::jsonb),
  ('curcumin', 'IL18', 'moderate', 'oral', 'Inhibits NLRP3 inflammasome assembly and IL-18 maturation in cell models.', true, true, 76, 'marker_severity_points * evidence_weight * modality_match', '["37"]'::jsonb),

  -- CRP
  ('iv_vitamin_c', 'CRP', 'strong', 'iv', 'High-dose IV vitamin C reduced CRP in clinical series; meta-analysis confirms inflammatory markers.', true, true, 92, 'marker_severity_points * evidence_weight * modality_match', '["A21","A27"]'::jsonb),
  ('iv_glutathione', 'CRP', 'strong', 'iv', 'Placebo-controlled RCT: blunted hsCRP and TNF-α (NOX2-mediated inflammatory response).', true, true, 88, 'marker_severity_points * evidence_weight * modality_match', '["A2"]'::jsonb),
  ('iv_omega3_lipid_emulsion', 'CRP', 'strong', 'iv', 'Parenteral omega-3 reduces pro-inflammatory eicosanoid and cytokine production.', true, true, 86, 'marker_severity_points * evidence_weight * modality_match', '["A4"]'::jsonb),
  ('omega3_epa_dha', 'CRP', 'strong', 'oral', 'Multiple meta-analyses: omega-3 lowers CRP across populations.', true, true, 90, 'marker_severity_points * evidence_weight * modality_match', '["R11","3","16"]'::jsonb),
  ('curcumin', 'CRP', 'strong', 'oral', 'Umbrella meta-analysis: large effect size for CRP reduction.', true, true, 89, 'marker_severity_points * evidence_weight * modality_match', '["A34"]'::jsonb),
  ('alpha_lipoic_acid', 'CRP', 'strong', 'oral', 'Meta-analysis: significant CRP reduction (WMD −0.29 mg/L) with IL-6/TNF-α context.', true, true, 86, 'marker_severity_points * evidence_weight * modality_match', '["A12"]'::jsonb),
  ('vitamin_d3', 'CRP', 'strong', 'oral', 'RCT evidence: consistent CRP effects in clinical settings.', true, true, 84, 'marker_severity_points * evidence_weight * modality_match', '["A24"]'::jsonb),
  ('zinc', 'CRP', 'moderate', 'oral', 'Meta-analysis: CRP and TNF-α reductions via NF-κB/A20 pathway.', true, true, 78, 'marker_severity_points * evidence_weight * modality_match', '["A5"]'::jsonb),
  ('magnesium_glycinate', 'CRP', 'moderate', 'oral', 'RCT meta-analysis: magnesium lowers inflammatory parameters (indirect CRP context).', true, true, 58, 'marker_severity_points * evidence_weight * modality_match', '["A43"]'::jsonb),
  ('probiotics_gut_microbiome', 'CRP', 'moderate', 'oral', 'Gut microbiome modulation lowers LPS load and CRP (gut–immune axis education).', true, true, 62, 'marker_severity_points * evidence_weight * modality_match', '["RA6"]'::jsonb),

  -- IFNG
  ('curcumin', 'IFNG', 'moderate', 'oral', 'Modulates IFN-γ signaling via STAT1/JAK/NF-κB suppression (education context).', true, true, 72, 'marker_severity_points * evidence_weight * modality_match', '["RA33"]'::jsonb),
  ('omega3_epa_dha', 'IFNG', 'moderate', 'oral', 'EPA/DHA shifts Th1/Th2 balance, reducing IFN-γ in human trials.', true, true, 74, 'marker_severity_points * evidence_weight * modality_match', '["16"]'::jsonb),
  ('vitamin_d3', 'IFNG', 'moderate', 'oral', 'VDR activation suppresses Th1/IFN-γ axis in inflammatory education.', true, true, 72, 'marker_severity_points * evidence_weight * modality_match', '["A24"]'::jsonb),

  -- MCP1
  ('omega3_epa_dha', 'MCP1', 'moderate', 'oral', 'Reduces MCP-1 (CCL2) in adipose tissue and circulation.', true, true, 76, 'marker_severity_points * evidence_weight * modality_match', '["16","A4"]'::jsonb),
  ('curcumin', 'MCP1', 'moderate', 'oral', 'Reduces MCP-1 transcription via NF-κB inhibition in metabolic syndrome studies.', true, true, 74, 'marker_severity_points * evidence_weight * modality_match', '["A23"]'::jsonb),
  ('resveratrol', 'MCP1', 'moderate', 'oral', 'Sirt1-mediated NF-κB inhibition; MCP-1 suppression in endothelial/adipose models.', true, true, 70, 'marker_severity_points * evidence_weight * modality_match', '["6"]'::jsonb),

  -- TLR4
  ('zinc', 'TLR4', 'moderate', 'oral', 'Zinc modulates NF-κB/A20 and TLR4 downstream signaling in immune cells.', true, true, 76, 'marker_severity_points * evidence_weight * modality_match', '["RA37","A11"]'::jsonb),
  ('curcumin', 'TLR4', 'moderate', 'oral', 'Inhibits TLR4-mediated NF-κB activation.', true, true, 74, 'marker_severity_points * evidence_weight * modality_match', '["A23"]'::jsonb),
  ('omega3_epa_dha', 'TLR4', 'moderate', 'oral', 'DHA/EPA compete with LPS at TLR4 and modulate downstream signaling.', true, true, 76, 'marker_severity_points * evidence_weight * modality_match', '["16"]'::jsonb),
  ('probiotics_gut_microbiome', 'TLR4', 'moderate', 'oral', 'Reduces gut-derived LPS and TLR4 activation via barrier integrity.', true, true, 72, 'marker_severity_points * evidence_weight * modality_match', '["RA6"]'::jsonb),

  -- NOS2
  ('iv_vitamin_c', 'NOS2', 'moderate', 'iv', 'Inhibits NF-κB; reduces iNOS/COX-2 transcription (IκB-α stabilization).', true, true, 80, 'marker_severity_points * evidence_weight * modality_match', '["A19","A21"]'::jsonb),
  ('iv_glutathione', 'NOS2', 'moderate', 'iv', 'Reduces NOX2 oxidative stress driving iNOS upregulation.', true, true, 76, 'marker_severity_points * evidence_weight * modality_match', '["A2"]'::jsonb),
  ('alpha_lipoic_acid', 'NOS2', 'moderate', 'oral', 'Suppresses NF-κB; meta-analyses show lower pro-inflammatory mediators.', true, true, 74, 'marker_severity_points * evidence_weight * modality_match', '["A12"]'::jsonb),
  ('curcumin', 'NOS2', 'moderate', 'oral', 'HO-1 induction and NF-κB suppression; iNOS inhibition in macrophage models.', true, true, 72, 'marker_severity_points * evidence_weight * modality_match', '["A23"]'::jsonb),
  ('resveratrol', 'NOS2', 'moderate', 'oral', 'Sirt1–NF-κB signaling reduces iNOS in endothelial and immune cells.', true, true, 70, 'marker_severity_points * evidence_weight * modality_match', '["6"]'::jsonb),

  -- COX2
  ('iv_vitamin_c', 'COX2', 'moderate', 'iv', 'Inhibits NF-κB; reduces COX-2 transcription (ascorbate–COX pathway education).', true, true, 80, 'marker_severity_points * evidence_weight * modality_match', '["A19","RA32"]'::jsonb),
  ('omega3_epa_dha', 'COX2', 'strong', 'oral', 'EPA/DHA compete for COX-2; lowers PGE2 — consistent human evidence.', true, true, 90, 'marker_severity_points * evidence_weight * modality_match', '["R11","16","17"]'::jsonb),
  ('curcumin', 'COX2', 'moderate', 'oral', 'Inhibits COX-2 expression via NF-κB suppression.', true, true, 78, 'marker_severity_points * evidence_weight * modality_match', '["A23"]'::jsonb),
  ('resveratrol', 'COX2', 'moderate', 'oral', 'Inhibits COX-2 via AP-1 and NF-κB suppression.', true, true, 74, 'marker_severity_points * evidence_weight * modality_match', '["6"]'::jsonb),
  ('green_tea_egcg', 'COX2', 'moderate', 'oral', 'EGCG inhibits COX-2 and NF-κB (systematic review context).', true, true, 72, 'marker_severity_points * evidence_weight * modality_match', '["A13"]'::jsonb),

  -- NLRP3
  ('iv_nac', 'NLRP3', 'moderate', 'iv', 'NAC replenishes glutathione; reduces ROS priming NLRP3 inflammasome.', true, true, 78, 'marker_severity_points * evidence_weight * modality_match', '["A3"]'::jsonb),
  ('iv_vitamin_c', 'NLRP3', 'moderate', 'iv', 'Nrf2 / oxidative stress support; attenuates ROS-driven NLRP3 priming.', true, true, 76, 'marker_severity_points * evidence_weight * modality_match', '["A27"]'::jsonb),
  ('curcumin', 'NLRP3', 'strong', 'oral', 'Polyphenols inhibit NLRP3 inflammasome assembly and IL-1β/IL-18 release.', true, true, 84, 'marker_severity_points * evidence_weight * modality_match', '["37"]'::jsonb),
  ('resveratrol', 'NLRP3', 'strong', 'oral', 'Polyphenol inhibits NLRP3 inflammasome (paired with curcumin in framework).', true, true, 82, 'marker_severity_points * evidence_weight * modality_match', '["37"]'::jsonb),
  ('omega3_epa_dha', 'NLRP3', 'moderate', 'oral', 'EPA/DHA abolish NLRP3 activation via GPR120/β-arrestin-2 signaling.', true, true, 82, 'marker_severity_points * evidence_weight * modality_match', '["A18"]'::jsonb),
  ('zinc', 'NLRP3', 'moderate', 'oral', 'RCT: decreased NLRP3 and caspase-1 expression.', true, true, 80, 'marker_severity_points * evidence_weight * modality_match', '["A5"]'::jsonb),
  ('alpha_lipoic_acid', 'NLRP3', 'moderate', 'oral', 'Reduces mitochondrial ROS priming NLRP3 inflammasome.', true, true, 74, 'marker_severity_points * evidence_weight * modality_match', '["A12"]'::jsonb),

  -- CASP1
  ('iv_nac', 'CASP1', 'moderate', 'iv', 'Reduces oxidative stress driving NLRP3→CASP1 cascade.', true, true, 76, 'marker_severity_points * evidence_weight * modality_match', '["A3"]'::jsonb),
  ('zinc', 'CASP1', 'strong', 'oral', 'Placebo-controlled RCT: decreased caspase-1 expression with NLRP3 downregulation.', true, true, 87, 'marker_severity_points * evidence_weight * modality_match', '["A5"]'::jsonb),
  ('curcumin', 'CASP1', 'moderate', 'oral', 'Inhibits NLRP3→caspase-1→IL-1β cascade (NF-κB / inflammasome education).', true, true, 80, 'marker_severity_points * evidence_weight * modality_match', '["37","A23"]'::jsonb),
  ('resveratrol', 'CASP1', 'strong', 'oral', 'Polyphenol pair with curcumin: strong NLRP3 inflammasome inhibition in models.', true, true, 84, 'marker_severity_points * evidence_weight * modality_match', '["37"]'::jsonb),
  ('omega3_epa_dha', 'CASP1', 'moderate', 'oral', 'GPR120 signaling abolishes NLRP3 priming and caspase-1 activation.', true, true, 78, 'marker_severity_points * evidence_weight * modality_match', '["A18"]'::jsonb),

  -- HMOX1
  ('iv_vitamin_c', 'HMOX1', 'moderate', 'iv', 'Activates Nrf2 response; HO-1 upregulation as cytoprotective response.', true, true, 78, 'marker_severity_points * evidence_weight * modality_match', '["A21"]'::jsonb),
  ('iv_nac', 'HMOX1', 'moderate', 'iv', 'Thiol replenishment supports Nrf2/HMOX1 cytoprotective axis.', true, true, 74, 'marker_severity_points * evidence_weight * modality_match', '["A3"]'::jsonb),
  ('iv_glutathione', 'HMOX1', 'moderate', 'iv', 'Glutathione replenishment supports Nrf2/HMOX1 antioxidant axis.', true, true, 74, 'marker_severity_points * evidence_weight * modality_match', '["A2"]'::jsonb),
  ('sulforaphane', 'HMOX1', 'strong', 'oral', 'Potent dietary Nrf2 activator inducing HMOX1 (phase II enzyme).', true, true, 92, 'marker_severity_points * evidence_weight * modality_match', '["23"]'::jsonb),
  ('curcumin', 'HMOX1', 'moderate', 'oral', 'Nrf2/HO-1 activation (oral bioavailability limits human HMOX1 specificity).', true, true, 72, 'marker_severity_points * evidence_weight * modality_match', '["A23"]'::jsonb),
  ('resveratrol', 'HMOX1', 'moderate', 'oral', 'Induces HMOX1 via Nrf2 and Sirt1 activation.', true, true, 74, 'marker_severity_points * evidence_weight * modality_match', '["6"]'::jsonb),

  -- LDHA
  ('iv_b_vitamin_complex', 'LDHA', 'moderate', 'iv', 'Thiamine deficiency elevates LDH-A; B-vit supports PDH and aerobic metabolism.', true, true, 72, 'marker_severity_points * evidence_weight * modality_match', '["R35"]'::jsonb),
  ('curcumin_quercetin_polyphenol', 'LDHA', 'moderate', 'oral', 'Polyphenol blend reduces LDHA activity and lactate in exercise recovery contexts.', true, true, 70, 'marker_severity_points * evidence_weight * modality_match', '["R28"]'::jsonb),
  ('coq10', 'LDHA', 'moderate', 'oral', 'Supports mitochondrial aerobic metabolism; reduces reliance on LDH-driven glycolysis.', true, true, 68, 'marker_severity_points * evidence_weight * modality_match', '["R33"]'::jsonb),

  -- LDHB
  ('iv_b_vitamin_complex', 'LDHB', 'moderate', 'iv', 'B-vitamins support pyruvate dehydrogenase and LDH-B lactate recycling.', true, true, 72, 'marker_severity_points * evidence_weight * modality_match', '["R35"]'::jsonb),
  ('coq10', 'LDHB', 'moderate', 'oral', 'Supports electron transport and aerobic metabolism with LDH-B function.', true, true, 68, 'marker_severity_points * evidence_weight * modality_match', '["R33"]'::jsonb),

  -- MMP9
  ('curcumin', 'MMP9', 'moderate', 'oral', 'Inhibits NF-κB–driven MMP-9 transcription (PBMC / IκB-α protection).', true, true, 76, 'marker_severity_points * evidence_weight * modality_match', '["RA17"]'::jsonb),
  ('resveratrol', 'MMP9', 'moderate', 'oral', 'Suppresses MMP-9 via NF-κB and AP-1 inhibition.', true, true, 74, 'marker_severity_points * evidence_weight * modality_match', '["RA20"]'::jsonb),
  ('omega3_epa_dha', 'MMP9', 'moderate', 'oral', 'Reduces MMP-9 in inflammatory contexts via prostaglandin/NF-κB modulation.', true, true, 72, 'marker_severity_points * evidence_weight * modality_match', '["16"]'::jsonb),

  -- CD163
  ('omega3_epa_dha', 'CD163', 'moderate', 'oral', 'Promotes M2 macrophage polarization; CD163 as resolution-phase marker.', true, true, 70, 'marker_severity_points * evidence_weight * modality_match', '["16"]'::jsonb)
on conflict (compound_code, marker_code, modality) do update set
  evidence_grade = excluded.evidence_grade,
  mechanism_clinical_basis = excluded.mechanism_clinical_basis,
  supports_marker_card = excluded.supports_marker_card,
  supports_top5 = excluded.supports_top5,
  rank_weight = excluded.rank_weight,
  aggregation_score_formula = excluded.aggregation_score_formula,
  reference_codes = excluded.reference_codes,
  updated_at = now();

-- ---------------------------------------------------------------------------
-- intervention_config: marker_to_compounds index (documentation / admin mirror)
-- ---------------------------------------------------------------------------
do $cfg$
begin
  if to_regclass('public.intervention_config') is null then
    raise notice '019: intervention_config missing';
  elsif exists (
    select 1 from public.intervention_config
    where partner_id is null and config_key = 'ixg_supplementation_framework'
  ) then
    update public.intervention_config
    set config_value = jsonb_set(
      config_value,
      '{marker_to_compounds}',
      jsonb_build_object(
        'IL6', jsonb_build_array(
          'iv_vitamin_c', 'iv_nac', 'curcumin', 'omega3_epa_dha', 'alpha_lipoic_acid', 'resveratrol', 'zinc', 'magnesium_glycinate'
        ),
        'TNFA', jsonb_build_array(
          'iv_vitamin_c', 'iv_nac', 'resveratrol', 'curcumin', 'omega3_epa_dha', 'alpha_lipoic_acid', 'zinc', 'magnesium_glycinate'
        ),
        'IL1B', jsonb_build_array(
          'iv_vitamin_c', 'iv_nac', 'curcumin', 'resveratrol', 'omega3_epa_dha', 'vitamin_d3', 'zinc'
        ),
        'IL8', jsonb_build_array(
          'iv_vitamin_c', 'iv_omega3_lipid_emulsion', 'omega3_epa_dha', 'curcumin', 'zinc'
        ),
        'IL10', jsonb_build_array(
          'iv_vitamin_c', 'omega3_epa_dha', 'probiotics_gut_microbiome'
        ),
        'IL17', jsonb_build_array(
          'vitamin_d3', 'omega3_epa_dha', 'curcumin'
        ),
        'IL18', jsonb_build_array(
          'nad_precursor_nr_nmn', 'omega3_epa_dha', 'alpha_lipoic_acid', 'curcumin'
        ),
        'CRP', jsonb_build_array(
          'iv_vitamin_c', 'iv_glutathione', 'iv_omega3_lipid_emulsion', 'omega3_epa_dha', 'curcumin', 'alpha_lipoic_acid', 'vitamin_d3', 'zinc', 'magnesium_glycinate', 'probiotics_gut_microbiome'
        ),
        'IFNG', jsonb_build_array(
          'curcumin', 'omega3_epa_dha', 'vitamin_d3'
        ),
        'MCP1', jsonb_build_array(
          'omega3_epa_dha', 'curcumin', 'resveratrol'
        ),
        'TLR4', jsonb_build_array(
          'zinc', 'curcumin', 'omega3_epa_dha', 'probiotics_gut_microbiome'
        ),
        'NOS2', jsonb_build_array(
          'iv_vitamin_c', 'iv_glutathione', 'alpha_lipoic_acid', 'curcumin', 'resveratrol'
        ),
        'COX2', jsonb_build_array(
          'iv_vitamin_c', 'omega3_epa_dha', 'curcumin', 'resveratrol', 'green_tea_egcg'
        ),
        'NLRP3', jsonb_build_array(
          'iv_nac', 'iv_vitamin_c', 'curcumin', 'resveratrol', 'omega3_epa_dha', 'zinc', 'alpha_lipoic_acid'
        ),
        'CASP1', jsonb_build_array(
          'iv_nac', 'zinc', 'curcumin', 'resveratrol', 'omega3_epa_dha'
        ),
        'HMOX1', jsonb_build_array(
          'iv_vitamin_c', 'iv_nac', 'iv_glutathione', 'sulforaphane', 'curcumin', 'resveratrol'
        ),
        'LDHA', jsonb_build_array(
          'iv_b_vitamin_complex', 'curcumin_quercetin_polyphenol', 'coq10'
        ),
        'LDHB', jsonb_build_array(
          'iv_b_vitamin_complex', 'coq10'
        ),
        'MMP9', jsonb_build_array(
          'curcumin', 'resveratrol', 'omega3_epa_dha'
        ),
        'CD163', jsonb_build_array(
          'omega3_epa_dha'
        )
      )
    )
    where partner_id is null
      and config_key = 'ixg_supplementation_framework';
  end if;
end $cfg$;
