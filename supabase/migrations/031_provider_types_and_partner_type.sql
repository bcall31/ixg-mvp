-- Provider types reference + partner link
-- See docs/v3/Custom Intervention Information Developer Outline.pdf (Phase 1)

create table if not exists public.provider_types (
  key text primary key,
  label text not null,
  description text,
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.provider_types enable row level security;

drop policy if exists "provider_types readable by authenticated" on public.provider_types;
create policy "provider_types readable by authenticated"
  on public.provider_types for select to authenticated
  using (true);

-- Seed recommended initial list (keys must remain stable).
insert into public.provider_types (key, label, sort_order, is_active)
values
  ('traditional_regulated_medicine_or_clinic', 'Traditional Regulated Medicine or Clinic', 1, true),
  ('functional_medicine_clinic', 'Functional Medicine Clinic', 2, true),
  ('integrative_medicine_clinic', 'Integrative Medicine Clinic', 3, true),
  ('longevity_clinic', 'Longevity Clinic', 4, true),
  ('wellness_clinic', 'Wellness Clinic', 5, true),
  ('iv_therapy_studio', 'IV Therapy Studio', 6, true),
  ('med_spa', 'Med Spa', 7, true),
  ('hormone_optimization_clinic', 'Hormone Optimization Clinic', 8, true),
  ('nutrition_practice', 'Nutrition Practice', 9, true),
  ('registered_dietitian_or_nutritionist', 'Registered Dietitian or Nutritionist', 10, true),
  ('health_coaching_practice', 'Health Coaching Practice', 11, true),
  ('fitness_or_personal_training', 'Fitness or Personal Training', 12, true),
  ('performance_training_facility', 'Performance Training Facility', 13, true),
  ('recovery_or_regeneration_center', 'Recovery or Regeneration Center', 14, true),
  ('chiropractic_practice', 'Chiropractic Practice', 15, true),
  ('physical_therapy_or_rehab', 'Physical Therapy or Rehab', 16, true),
  ('mental_health_or_stress_resilience', 'Mental Health or Stress Resilience', 17, true),
  ('sleep_health_practice', 'Sleep Health Practice', 18, true),
  ('supplement_or_nutraceutical_company', 'Supplement or Nutraceutical Company', 19, true),
  ('employer_wellness_program', 'Employer Wellness Program', 20, true),
  ('concierge_health_practice', 'Concierge Health Practice', 21, true),
  ('diagnostic_or_lab_partner', 'Diagnostic or Lab Partner', 22, true),
  ('biohacking_or_optimization_center', 'Biohacking or Optimization Center', 23, true),
  ('other_wellness_company', 'Other Wellness Company', 24, true)
on conflict (key) do update set
  label = excluded.label,
  sort_order = excluded.sort_order,
  is_active = excluded.is_active;

alter table public.partners
  add column if not exists provider_type_key text references public.provider_types(key);

create index if not exists idx_partners_provider_type_key
  on public.partners(provider_type_key);

-- Backfill existing providers to a safe default.
update public.partners
set provider_type_key = 'other_wellness_company'
where provider_type_key is null;

