-- Promote a user to admin (e.g. one you created in Authentication → Users)
-- Run in: Supabase Dashboard → SQL Editor
--
-- 1. Replace your@email.com with the user's email.
-- 2. Run. (No partner, name = email. To add a partner later, run: UPDATE profiles SET partner_id = (SELECT id FROM partners WHERE slug = 'demo' LIMIT 1) WHERE id = (SELECT id FROM auth.users WHERE email = 'your@email.com');)

INSERT INTO profiles (id, role, partner_id, full_name)
SELECT
  u.id,
  'admin',
  NULL,
  COALESCE(u.raw_user_meta_data->>'full_name', u.email)
FROM auth.users u
WHERE u.email = 'your@email.com'
ON CONFLICT (id) DO UPDATE
SET role = 'admin', partner_id = NULL;
