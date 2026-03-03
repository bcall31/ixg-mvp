-- Run after creating the `provider-assets` bucket in the Supabase dashboard.
-- This script assumes the bucket id is exactly `provider-assets`.

-- 1) Allow authenticated users (providers, admins, patients) to upload / update / delete
create policy "provider-assets authenticated full access"
on storage.objects
for all
to authenticated
using (bucket_id = 'provider-assets')
with check (bucket_id = 'provider-assets');

-- 2) Allow anyone (public) to read images from this bucket
--    (bucket itself does NOT need to be marked public if this policy exists)
create policy "provider-assets public read"
on storage.objects
for select
to public
using (bucket_id = 'provider-assets');
