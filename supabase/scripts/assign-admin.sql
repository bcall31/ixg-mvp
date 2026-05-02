
UPDATE profiles p
SET role = 'admin'
FROM auth.users u
WHERE p.id = u.id AND u.email = 'your@email.com';
