-- Global intervention bullet library for "What this may mean for you" / getInterventionsForResult.
-- Matches supabase/scripts/intervention-library-seed.json (loaded manually via POST /api/admin/import-interventions).
-- Prerequisite: public.intervention_subcategories from supabase/scripts/intervention-library.sql

DO $migration$
BEGIN
  IF to_regclass('public.interventions') IS NULL
     OR to_regclass('public.intervention_subcategories') IS NULL THEN
    RAISE NOTICE '026_seed_public_interventions_mvp: skipped — run supabase/scripts/intervention-library.sql first.';
    RETURN;
  END IF;

  WITH seed(ord, category_id, sub_id, bullets, disclaimer_md) AS (
    SELECT * FROM (VALUES
      (1, 'sleep_circadian', 'sleep_schedule',
        jsonb_build_array(
          'Aim for a consistent sleep and wake time each day.',
          'Weekday and weekend variation of more than 1–2 hours can disrupt circadian alignment.'
        ),
        'If you have a diagnosed sleep disorder, discuss changes with a licensed clinician.'::text),
      (2, 'sleep_circadian', 'sleep_duration',
        jsonb_build_array(
          'Many adults aim for 7–9 hours of sleep per night.',
          'Quality and consistency matter as much as total duration.'
        ),
        'Individual needs vary; discuss with a healthcare provider if you have sleep concerns.'::text),
      (3, 'sleep_circadian', 'morning_light',
        jsonb_build_array(
          'Morning light exposure helps set your circadian rhythm.',
          'Consider time outdoors or near a window within the first hour of waking.'
        ),
        NULL::text),
      (4, 'stress_regulation', 'paced_breathing',
        jsonb_build_array(
          'Paced breathing (e.g., 4–6 breaths per minute) is commonly studied for calming the nervous system.',
          'Practice in a quiet setting for a few minutes daily.'
        ),
        'Not a substitute for professional care; discuss with a clinician if you have anxiety or breathing conditions.'::text),
      (5, 'stress_regulation', 'mindfulness',
        jsonb_build_array(
          'Mindfulness and meditation are widely studied for stress and emotional regulation.',
          'Short daily practice can support consistency.'
        ),
        NULL::text),
      (6, 'nutrition_patterns', 'protein_adequacy',
        jsonb_build_array(
          'Adequate protein from food supports muscle and recovery.',
          'Spread intake across meals when possible.'
        ),
        'Dietary needs are individual; consider discussing with a registered dietitian or clinician.'::text),
      (7, 'nutrition_patterns', 'fiber',
        jsonb_build_array(
          'Fiber from vegetables, fruits, and whole grains supports gut and metabolic health.',
          'Increase intake gradually and with adequate hydration.'
        ),
        NULL::text),
      (8, 'nutrition_patterns', 'ultra_processed',
        jsonb_build_array(
          'Many people explore reducing ultra-processed foods in favor of whole or minimally processed options.',
          'Small, sustained changes are often more manageable.'
        ),
        'Nutrition should be tailored to individual needs and conditions.'::text),
      (9, 'hydration_electrolytes', 'daily_hydration',
        jsonb_build_array(
          'Consistent daily hydration supports performance and recovery.',
          'Thirst and urine color are simple cues; increase intake in heat or with activity.'
        ),
        NULL::text),
      (10, 'training_movement', 'aerobic_base',
        jsonb_build_array(
          'Easy aerobic sessions build base fitness and support recovery.',
          'Keep intensity conversational for most of these sessions.'
        ),
        'Adjust training with a coach or clinician if you have health conditions or injuries.'::text),
      (11, 'training_movement', 'deload',
        jsonb_build_array(
          'Periodic deload or recovery weeks can help manage cumulative load.',
          'Reduce volume or intensity rather than stopping entirely when planned.'
        ),
        'Training load should be individualized; consider working with a coach or clinician.'::text),
      (12, 'recovery_tissue', 'recovery_days',
        jsonb_build_array(
          'Plan recovery days into your week to allow adaptation.',
          'Light movement or stretching on recovery days is optional and individual.'
        ),
        NULL::text),
      (13, 'recovery_tissue', 'sauna',
        jsonb_build_array(
          'Heat exposure (e.g., sauna) is commonly used for general wellness and recovery.',
          'Duration and frequency should be tailored to individual tolerance and health status.'
        ),
        'Sauna is not appropriate for everyone; discuss with a licensed clinician before starting.'::text),
      (14, 'oxidative_balance', 'antioxidant_foods',
        jsonb_build_array(
          'Food-based antioxidant patterns (e.g., varied fruits and vegetables) support oxidative balance.',
          'Focus on whole foods rather than high-dose antioxidant supplements unless advised by a clinician.'
        ),
        'For education only; not a treatment plan. Discuss with a healthcare professional.'::text),
      (15, 'partner_services', 'results_review',
        jsonb_build_array(
          'Book a results review to discuss your panel with a qualified provider.',
          'Personalized interpretation and next steps can be tailored to your history and goals.'
        ),
        NULL::text)
    ) AS v(ord, category_id, sub_id, bullets, disclaimer_md)
  )
  INSERT INTO public.interventions (
    partner_id, category_id, subcategory_id, label, bullets, disclaimer_md, is_active, sort_order
  )
  SELECT
    NULL,
    s.category_id,
    isc.id,
    NULL::text,
    s.bullets,
    s.disclaimer_md,
    true,
    s.ord
  FROM seed s
  JOIN public.intervention_subcategories isc
    ON isc.category_id = s.category_id AND isc.sub_id = s.sub_id
  WHERE NOT EXISTS (
    SELECT 1
    FROM public.interventions i
    WHERE i.partner_id IS NULL
      AND i.subcategory_id = isc.id
  );
END;
$migration$;
