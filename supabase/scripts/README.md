# Supabase scripts

Run these in the **Supabase Dashboard → SQL Editor** (or via `supabase db execute` if using the CLI).

- **create-admin.sql** — Promote an existing Auth user to admin (no partner by default). See comments in the file.
- **assign-admin-partner.sql** — Assign an admin to a partner so they can create providers. Use this if "Create provider" returns "Admin has no partner assigned".
