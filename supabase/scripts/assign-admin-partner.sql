-- Assign an admin to a partner (so they can create providers for that partner)
-- Run in: Supabase Dashboard → SQL Editor
--
-- 1. Replace your@email.com with the admin's email.
-- 2. Replace demo with the partner slug (from: SELECT slug FROM partners;).
-- 3. Run.

UPDATE profiles p
SET partner_id = (SELECT id FROM partners WHERE slug = 'demo' LIMIT 1)
FROM auth.users u
WHERE p.id = u.id AND u.email = 'your@email.com';
