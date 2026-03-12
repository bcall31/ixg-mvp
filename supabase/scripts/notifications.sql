-- Notifications feature: per-user inbox for providers and individuals.
-- Each notification belongs to a single recipient (profiles.id) and is readable only by them.

create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references profiles(id) on delete cascade,
  actor_id uuid references profiles(id) on delete set null,
  kind text not null default 'retest_scheduled',
  title text,
  body text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

alter table notifications enable row level security;

-- Recipients can read their own notifications
create policy "notifications readable"
  on notifications
  for select
  to authenticated
  using (recipient_id = auth.uid());

-- Any authenticated user can insert a notification where they are the actor.
-- (In practice you may further constrain this from API routes.)
create policy "notifications insertable by actor"
  on notifications
  for insert
  to authenticated
  with check (actor_id = auth.uid());

-- Example seed: schedule a retest notification from an individual to their provider
-- Replace {provider_profile_id} and {individual_profile_id} with real profile IDs.
-- insert into notifications (recipient_id, actor_id, kind, title, body)
-- values (
--   '{provider_profile_id}'::uuid,
--   '{individual_profile_id}'::uuid,
--   'retest_scheduled',
--   'Retest scheduled',
--   'Name has scheduled a retest.'
-- );

