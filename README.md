# Creative Choices -- Phase 1 (Core Platform)

Home-care/caregiver coordination app. React + Supabase (Postgres, Auth, Row
Level Security). Demo/placeholder data only -- no real client information.

## Stack

- **Frontend:** React 19 + Vite + React Router + Tailwind CSS (mobile-first)
- **Backend:** Supabase (Postgres database, Auth, Row Level Security -- no
  custom server, no browser/local storage of app data)

## Local setup

1. **Create a Supabase project** at [supabase.com](https://supabase.com) (free tier is fine).
2. **Run the schema:** open your project's SQL Editor and paste in the
   contents of `supabase/schema.sql`, then run it. This creates every table
   and Row Level Security policy the app needs.
3. **Configure the frontend:**
   ```bash
   cp .env.example .env
   # fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
   # (Dashboard > Project Settings > API)
   ```
4. **Install and run:**
   ```bash
   npm install
   npm run dev
   ```
   Vite prints a `Network:` URL (not just `localhost`) -- open that on your
   phone while it's on the same WiFi network to test the caregiver mobile view
   on a real device.

## Seeding demo data

The seed script creates real (but fake) login accounts, so it needs your
project's **service role key** (Project Settings > API -- never put this key
in `.env` or the frontend, it bypasses Row Level Security entirely):

```bash
SUPABASE_URL=https://your-project-ref.supabase.co \
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key \
node supabase/seed.js
```

This creates:
- 1 admin login + 2 caregiver logins (password for all: `DemoPass123!`)
- 2 demo clients with care plans, emergency contacts, and checklist templates
- Certifications, client assignments, and a few scheduled visits (today + tomorrow)

Demo logins:
| Role      | Email                                  | Password       |
|-----------|-----------------------------------------|----------------|
| Admin     | admin@demo.creativechoices.test         | DemoPass123!   |
| Caregiver | jordan@demo.creativechoices.test        | DemoPass123!   |
| Caregiver | sam@demo.creativechoices.test           | DemoPass123!   |

## Inviting real caregivers later

Creating new logins requires the service role key, which must never run in
the browser. Use **Supabase Dashboard > Authentication > Invite user**, and
set their User Metadata to `{"full_name": "...", "role": "caregiver"}` --
their `profiles` row is created automatically by a database trigger the
moment they accept. Then go to Admin > Staff in the app to set their phone
number, certifications, and client assignments.

## Project structure

```
src/
  lib/supabaseClient.js       Shared Supabase client
  contexts/AuthContext.jsx    Session + role, everywhere
  components/ProtectedRoute.jsx
  pages/Login.jsx
  pages/admin/                Clients, Staff, weekly Schedule
  pages/caregiver/             Today's visits, per-visit checklist + start/end
supabase/
  schema.sql                  Tables + Row Level Security policies
  seed.js                     Demo data seed script (needs service role key)
```

## Definition of done (Phase 1)

- [x] Admin can add a client and staff member, schedule a visit, and see it on the weekly calendar
- [x] Caregiver can log in on a phone, see today's visits, check off tasks, and close a visit

## Pushing to your own GitHub repo

```bash
git init
git add .
git commit -m "Phase 1: core platform (React + Supabase)"
git branch -M main
git remote add origin https://github.com/<your-username>/<repo-name>.git
git push -u origin main
```
