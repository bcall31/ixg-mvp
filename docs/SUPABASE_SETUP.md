# Connecting to Supabase: Local vs Production

The app uses two env vars for Supabase: **URL** and **anon key**. You can use one Supabase project for both local and production, or separate projects (recommended: one for dev, one for prod).

---

## 1. Local development

### Option A: Supabase cloud project (simplest)

Use a **single Supabase project** as your “dev” database (or share with prod if you prefer).

1. **Create a project** (if you don’t have one)
   - Go to [supabase.com](https://supabase.com) → Dashboard → **New project**.
   - Pick org, name (e.g. `ixg-companion-dev`), database password, region.

2. **Get URL and anon key**
   - In the project: **Settings** (gear) → **API**.
   - Copy:
     - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
     - **Project API keys** → **anon public** → `NEXT_PUBLIC_SUPABASE_ANON_KEY`

3. **Create `.env.local`** in the project root (same folder as `package.json`):

   ```bash
   # .env.local (do not commit; already in .gitignore)
   NEXT_PUBLIC_SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
   # Required only for Admin portal "Create provider" (get from Settings → API → service_role)
   # SUPABASE_SERVICE_ROLE_KEY=eyJhbG...
   ```

4. **Run the migrations**
   - In Supabase Dashboard: **SQL Editor** → **New query**.
   - Paste and run `supabase/migrations/001_initial.sql`, then `002_provider_update_partners.sql`.
   - Click **Run**. You should see “Success” and tables like `profiles`, `partners`, `tests`, `results`, `consents`.

5. **Create report forms & markers tables**
   - Still in the SQL Editor, open a new query tab.
   - Paste and run `supabase/scripts/report-forms-and-markers.sql`.
   - This creates the `report_forms` and `markers` tables, applies RLS policies, and seeds the three canonical forms (APX, TAI, WLR).

5. **Auth redirect (required for email confirmation)**
   - **Authentication** → **URL Configuration**.
   - Add these **Redirect URLs**:
     - `http://localhost:3000/auth/callback` (required: where the email confirmation link sends users; server exchanges the code for a session here)
     - `http://localhost:3000/auth/confirm` (optional: if you use token_hash links)
     - `http://localhost:3000`
   - Set **Site URL** to `http://localhost:3000` so confirmation emails use the right base.

7. **Start the app**

   ```bash
   npm run dev
   ```

   Open `http://localhost:3000`. Sign up from the app; the first login will create a row in `profiles`. If you see “Cannot find module” or auth errors, confirm `.env.local` is present and the dev server was restarted after adding it.

---

### Option B: Supabase local (CLI, full local DB)

Runs Postgres + Auth + Studio on your machine. Good for offline work or isolated dev DB.

1. **Install Supabase CLI**

   ```bash
   npm install -g supabase
   ```

   Or: [Install guide](https://supabase.com/docs/guides/cli).

2. **Login and init**

   ```bash
   cd /path/to/iXG-BioSignals-Companion
   supabase login
   supabase init
   ```

3. **Copy the migration into the CLI migration folder**

   The repo already has `supabase/migrations/001_initial.sql`. If you ran `supabase init`, it may have created `supabase/migrations/` with a timestamped file; you can move or copy `001_initial.sql` there (or link the existing file). Then:

   ```bash
   supabase db reset
   ```

   That applies migrations and resets the local DB.

4. **Start local Supabase**

   ```bash
   supabase start
   ```

   The CLI will print:
   - **API URL** (e.g. `http://127.0.0.1:54321`)
   - **anon key** (long JWT)

5. **Use those in `.env.local`**

   ```bash
   NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key from supabase start>
   ```

6. **Auth redirect for local**
   - In the output of `supabase start`, use the suggested redirect URL (e.g. `http://127.0.0.1:54321/...`) if you use the built-in Auth UI, or for this Next app add `http://localhost:3000/auth/callback` in **Authentication** in local Studio: `supabase status` → open Studio URL → **Authentication** → **URL Configuration**.

7. **Run the app**

   ```bash
   npm run dev
   ```

To stop local Supabase later: `supabase stop`.

---

## 2. Production (e.g. Vercel)

Use a **separate Supabase project** for production so dev data and prod data stay isolated.

1. **Create a production project**
   - Supabase Dashboard → **New project** (e.g. `ixg-companion-prod`).
   - Save the DB password somewhere safe.

2. **Apply the same schema**
   - **SQL Editor** → run `supabase/migrations/001_initial.sql`, then `002_provider_update_partners.sql`.

3. **Configure Auth redirect URLs**
   - **Authentication** → **URL Configuration**.
   - Add:
     - `https://your-app.vercel.app/auth/callback`
     - `https://your-app.vercel.app`
   - Replace `your-app` with your real Vercel URL (or custom domain).

4. **Add env vars in Vercel**
   - Vercel project → **Settings** → **Environment Variables**.
   - Add (for **Production**, and optionally Preview if you want):

   | Name                         | Value                    | Environment |
   |-----------------------------|--------------------------|-------------|
   | `NEXT_PUBLIC_SUPABASE_URL`  | `https://xxxx.supabase.co` | Production (and Preview if desired) |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | (anon key from Supabase **prod** project) | Production (and Preview if desired) |
   | `SUPABASE_SERVICE_ROLE_KEY`    | (service_role key; **secret**)            | Production (only if using Admin portal to create providers) |

   - Get the values from the **production** Supabase project: **Settings** → **API** (Project URL, anon public key, and optionally service_role for admin create-provider).

5. **Redeploy**
   - Trigger a new deploy (push to main or **Redeploy** in Vercel) so the new env vars are used.

---

## 3. Summary

| Environment | Where env vars live        | Supabase project              |
|-------------|----------------------------|-------------------------------|
| **Local**   | `.env.local` in repo root | One cloud project **or** `supabase start` (local) |
| **Production** | Vercel (or host) env vars | Separate **production** project |

Same code, different env:

- **Local:** `.env.local` → dev Supabase URL + anon key (or local URL + key from `supabase start`).
- **Production:** Vercel (or host) env → prod Supabase URL + anon key.

Never commit `.env` or `.env.local`; they are in `.gitignore`. Use `.env.example` as a template (without real keys).

---

## 4. Optional: Seed data for dev

To get a partner and sample result in your dev DB:

1. **Insert a partner** (SQL Editor in Supabase):

   ```sql
   INSERT INTO partners (slug, name, primary_color, accent_color, cta_consult_url, cta_retest_url)
   VALUES (
     'demo',
     'iXG Companion',
     '#2563eb',
     '#1d4ed8',
     '#book-consult',
     '#order-retest'
   );
   ```

2. **Link your user to that partner** (after sign-up, get your user id from **Authentication** → **Users**):

   ```sql
   UPDATE profiles
   SET partner_id = (SELECT id FROM partners WHERE slug = 'demo' LIMIT 1)
   WHERE id = 'your-auth-user-uuid';
   ```

3. **Optional: insert a test and result** so the dashboard shows real DB data instead of the sample JSON. You can copy the structure from `src/data/sample-result.json` into a row in `tests` and `results` (with `canonical_result` JSONB).

If you don’t seed, the app still works: it falls back to the sample result when the user has no rows in `results`.

---

## 5. Provider and Admin portals (secret URLs)

The app has two **unlinked** portals for providers and admins. Patients only see the main app; these URLs are shared directly with providers/admins.

| Portal            | URL                  | Who can access        |
|-------------------|----------------------|------------------------|
| **Provider portal** | `/provider-portal`   | Users with role `provider` |
| **Admin portal**    | `/admin-portal`      | Users with role `admin`   |

- **Provider portal**: Sign in (no sign-up). Dashboard: edit company branding (name, logo URL, colors, CTA URLs, enabled modules) and change password. Providers are created by admins.
- **Admin portal**: Sign in (no sign-up). Dashboard: create provider accounts (email + temporary password; assign to admin's partner), change own password. Admins cannot be created via the app.

**Create-provider (admin only)** uses the Supabase Auth Admin API and therefore requires **`SUPABASE_SERVICE_ROLE_KEY`** in the environment (Settings → API → service_role in Supabase). If this key is not set, "Create provider" in the admin portal will fail with an error; the rest of the app (and admin sign-in, password change) works without it.
