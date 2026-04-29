
UPDATE profiles p
SET partner_id = (SELECT id FROM partners WHERE slug = 'demo' LIMIT 1), 
role = 'provider'
FROM auth.users u
WHERE p.id = u.id AND u.email = 'your@email.com';
