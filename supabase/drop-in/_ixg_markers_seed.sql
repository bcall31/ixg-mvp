-- Auto-generated from supabase/scripts/ixg_markers_reference.csv
-- CSP reportable ranges: docs/v2/IXG New CSP Report Format PDF.pdf (p.1) — gene expression fold change 0.0 – 1.4 x;
-- LDHA:LDHB ratio 0.1 – 1.2 (ratio row; aligns with unified_inflammation scoring_config fold_change ratio bands).

-- Insert marker rows (skip names already present)
INSERT INTO markers (name, description, reference_range)
SELECT v.name, v.description, v.reference_range
FROM (
  VALUES
  ('IL6', 'Pro-inflammatory cytokine involved in immune signaling, exercise response, and systemic inflammation.', '0.0 - 1.4'::text),
  ('TNFA', 'Major inflammatory cytokine that regulates immune cells and is associated with systemic inflammation and metabolic dysfunction.', '0.0 - 1.4'::text),
  ('IL1B', 'Potent pro-inflammatory cytokine involved in immune activation, fever generation, and inflammasome signaling.', '0.0 - 1.4'::text),
  ('IL10', 'Anti-inflammatory cytokine that suppresses inflammatory responses and regulates immune balance.', '0.0 - 1.4'::text),
  ('IL18', 'Inflammatory cytokine linked to immune activation, oxidative stress, and metabolic inflammation.', '0.0 - 1.4'::text),
  ('CRP', 'Acute-phase protein produced by the liver and widely used as a clinical biomarker of systemic inflammation.', '0.0 - 1.4'::text),
  ('TIMP1', 'Regulates matrix metalloproteinases and plays a key role in tissue remodeling and extracellular matrix stability.', '0.0 - 1.4'::text),
  ('NLRP3', 'Core component of the inflammasome complex that activates inflammatory cytokines such as IL-1β.', '0.0 - 1.4'::text),
  ('COX2', 'Enzyme responsible for producing prostaglandins that drive inflammation and pain signaling.', '0.0 - 1.4'::text),
  ('NOS2', 'Produces nitric oxide during immune activation and oxidative stress, contributing to inflammatory signaling.', NULL::text),
  ('IL8', 'Chemokine that recruits neutrophils to sites of inflammation and tissue stress.', '0.0 - 1.4'::text),
  ('CD163', 'Macrophage surface receptor associated with anti-inflammatory or tissue-repair immune responses.', '0.0 - 1.4'::text),
  ('TLR4', 'Innate immune receptor that detects microbial components and activates inflammatory pathways.', '0.0 - 1.4'::text),
  ('LDHA', 'Metabolic enzyme that converts pyruvate to lactate and reflects glycolytic energy metabolism.', '0.0 - 1.4'::text),
  ('LDHB', 'Metabolic enzyme that converts lactate back to pyruvate and is associated with oxidative metabolism.', '0.0 - 1.4'::text),
  ('HMOX1', 'Stress-responsive antioxidant enzyme that protects cells from oxidative damage.', '0.0 - 1.4'::text),
  ('TGFB1', 'Multifunctional cytokine involved in tissue repair, fibrosis, immune regulation, and extracellular matrix production.', '0.0 - 1.4'::text),
  ('COL1A1', 'Gene encoding a major structural collagen protein important for connective tissue strength and repair.', NULL::text),
  ('MMP9', 'Enzyme that breaks down extracellular matrix proteins during tissue remodeling and inflammation.', '0.0 - 1.4'::text),
  ('IL1RA', 'Anti-inflammatory molecule that blocks IL-1 signaling to reduce inflammatory responses.', '0.0 - 1.4'::text),
  ('MCP1', 'Chemokine that recruits monocytes and macrophages to sites of tissue injury or inflammation.', '0.0 - 1.4'::text),
  ('IL17', 'Pro-inflammatory cytokine produced by Th17 cells that plays a role in autoimmune and chronic inflammatory diseases.', NULL::text),
  ('IFNG', 'Cytokine critical for innate and adaptive immunity against viral and intracellular pathogens.', '0.0 - 1.4'::text),
  ('CASP1', 'Protease that activates inflammatory cytokines such as IL-1β and IL-18 through inflammasome signaling.', '0.0 - 1.4'::text),
  ('CYCS', 'Mitochondrial protein involved in electron transport and apoptosis signaling during cellular stress.', '0.0 - 1.4'::text)
) AS v(name, description, reference_range)
WHERE NOT EXISTS (SELECT 1 FROM markers m WHERE m.name = v.name);

-- Refresh reference ranges from CSP PDF / catalog (existing rows may pre-date ranges)
UPDATE markers SET reference_range = '0.0 - 1.4'
WHERE name IN (
  'IL6', 'TNFA', 'IL1B', 'IL10', 'IL18', 'CRP', 'TIMP1', 'NLRP3', 'COX2', 'IL8', 'CD163', 'TLR4',
  'LDHA', 'LDHB', 'HMOX1', 'TGFB1', 'MMP9', 'IL1RA', 'MCP1', 'IFNG', 'CASP1', 'CYCS'
);

UPDATE markers SET reference_range = '0.1 - 1.2' WHERE name = 'LDHA : LDHB Ratio';

UPDATE markers SET reference_range = NULL WHERE name IN ('NOS2', 'COL1A1', 'IL17');

DO $$
DECLARE rec record;
BEGIN
  FOR rec IN
    SELECT * FROM (VALUES
      ('IL6'::text, ARRAY[1,3,2]::int[]),
      ('TNFA'::text, ARRAY[1,3,2]::int[]),
      ('IL1B'::text, ARRAY[1,2]::int[]),
      ('IL10'::text, ARRAY[1,2]::int[]),
      ('IL18'::text, ARRAY[1]::int[]),
      ('CRP'::text, ARRAY[1,3,2]::int[]),
      ('TIMP1'::text, ARRAY[1]::int[]),
      ('NLRP3'::text, ARRAY[1,3,2]::int[]),
      ('COX2'::text, ARRAY[1,2]::int[]),
      ('NOS2'::text, ARRAY[1,2]::int[]),
      ('IL8'::text, ARRAY[1,2]::int[]),
      ('CD163'::text, ARRAY[1,2]::int[]),
      ('TLR4'::text, ARRAY[1]::int[]),
      ('LDHA'::text, ARRAY[1,3,2]::int[]),
      ('LDHB'::text, ARRAY[1,3,2]::int[]),
      ('HMOX1'::text, ARRAY[1,3,2]::int[]),
      ('TGFB1'::text, ARRAY[1,2]::int[]),
      ('COL1A1'::text, ARRAY[1,2]::int[]),
      ('MMP9'::text, ARRAY[1]::int[]),
      ('IL1RA'::text, ARRAY[3]::int[]),
      ('MCP1'::text, ARRAY[2]::int[]),
      ('IL17'::text, ARRAY[2]::int[]),
      ('IFNG'::text, ARRAY[2]::int[]),
      ('CASP1'::text, ARRAY[2]::int[]),
      ('CYCS'::text, ARRAY[2]::int[])
    ) AS t(marker_name, form_types)
  LOOP
    INSERT INTO marker_map (report_form_id, marker_id, sort_order)
    SELECT rf.id, m.id,
      (SELECT COALESCE(MAX(mm.sort_order), -1) + 1 FROM marker_map mm WHERE mm.report_form_id = rf.id)
    FROM markers m
    CROSS JOIN LATERAL unnest(rec.form_types) AS x(t)
    JOIN report_forms rf ON rf.type = x.t
    WHERE m.name = rec.marker_name
    ON CONFLICT (report_form_id, marker_id) DO NOTHING;
  END LOOP;
END $$;
