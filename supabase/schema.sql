-- Creative Choices -- Supabase schema + Row Level Security policies.
-- Run this once in your Supabase project's SQL Editor (or via the Supabase
-- CLI: `supabase db push`) before running seed.sql.
--
-- Design notes:
--   * profiles.id === auth.users.id (1:1). A trigger below creates the row
--     automatically the moment someone signs up / accepts an invite, so the
--     app never has to manage that join itself.
--   * "clients" = the people receiving care (kept as `clients` rather than
--     Postgres's reserved-adjacent `client` to avoid confusion with the
--     Supabase client library).
--   * All data access is gated by Row Level Security, not by trusting the
--     frontend -- the anon key is safe to ship in the React bundle because
--     Postgres itself enforces who can see/change what.

-- ---------- profiles ----------
create table if not exists profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null,
  email text not null,
  phone text,
  role text not null check (role in ('admin', 'caregiver')),
  created_at timestamptz not null default now()
);

-- Auto-create a profile row when someone signs up (via invite or otherwise).
-- Role/full_name/phone are read from the auth invite's metadata, so admins
-- set them once when inviting (see Supabase Dashboard > Authentication >
-- Invite user > "User Metadata": { "full_name": "...", "role": "caregiver" }).
create or replace function handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, full_name, email, phone, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.email),
    new.email,
    new.raw_user_meta_data->>'phone',
    coalesce(new.raw_user_meta_data->>'role', 'caregiver')
  );
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure handle_new_user();

-- ---------- clients (people receiving care) ----------
create table if not exists clients (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  address text not null,
  home_lat double precision,  -- for GPS-verified (EVV-style) visit check-in
  home_lng double precision,
  emergency_contact_name text,
  emergency_contact_phone text,
  care_plan text,
  notes text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- staff certifications ----------
create table if not exists staff_certifications (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references profiles (id) on delete cascade,
  name text not null,
  issued_date date,
  expiration_date date,
  created_at timestamptz not null default now()
);

-- ---------- assignments (which caregiver can see/work with which client) ----------
create table if not exists assignments (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references profiles (id) on delete cascade,
  client_id uuid not null references clients (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (staff_id, client_id)
);

-- ---------- shifts (scheduled visits) ----------
create table if not exists shifts (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references profiles (id) on delete cascade,
  client_id uuid not null references clients (id) on delete cascade,
  shift_date date not null,
  start_time time,
  end_time time,
  created_at timestamptz not null default now()
);

-- ---------- checklist items (per-client task template) ----------
create table if not exists checklist_items (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients (id) on delete cascade,
  task_text text not null,
  category text, -- e.g. 'Medication', 'Meals', 'Hygiene', 'Mobility'
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- checklist completions (per VISIT, not just per day) ----------
create table if not exists checklist_completions (
  id uuid primary key default gen_random_uuid(),
  checklist_item_id uuid not null references checklist_items (id) on delete cascade,
  shift_id uuid not null references shifts (id) on delete cascade,
  staff_id uuid references profiles (id),
  client_id uuid not null references clients (id),
  completed_at timestamptz not null default now(),
  unique (checklist_item_id, shift_id)
);

-- ---------- visit logs (start/end tap, one row per shift) ----------
-- GPS verification fields are the data foundation for EVV (Electronic
-- Visit Verification) compliance: location + timestamp captured at both
-- start and end, checked against the client's registered address. This is
-- NOT full EVV certification by itself -- most state Medicaid programs
-- require submitting this data through a state-mandated aggregator (e.g.
-- Sandata, HHAeXchange), which is a separate enrollment/paperwork process.
-- What's captured here is exactly what that integration would need later.
create table if not exists visit_logs (
  id uuid primary key default gen_random_uuid(),
  shift_id uuid not null unique references shifts (id) on delete cascade,
  staff_id uuid not null references profiles (id),
  client_id uuid not null references clients (id),
  started_at timestamptz not null,
  ended_at timestamptz,
  start_lat double precision,
  start_lng double precision,
  start_distance_ft double precision,
  start_within_geofence boolean,
  end_lat double precision,
  end_lng double precision,
  end_distance_ft double precision,
  end_within_geofence boolean
);

-- ================= Row Level Security =================

alter table profiles enable row level security;
alter table clients enable row level security;
alter table staff_certifications enable row level security;
alter table assignments enable row level security;
alter table shifts enable row level security;
alter table checklist_items enable row level security;
alter table checklist_completions enable row level security;
alter table visit_logs enable row level security;

-- Helper: is the logged-in user an admin? `security definer` + fixed search
-- path avoids recursive-RLS issues when this is used inside other tables'
-- policies.
create or replace function is_admin()
returns boolean as $$
  select exists (
    select 1 from profiles where id = auth.uid() and role = 'admin'
  );
$$ language sql security definer set search_path = public;

create or replace function is_assigned_to_client(target_client_id uuid)
returns boolean as $$
  select exists (
    select 1 from assignments
    where staff_id = auth.uid() and client_id = target_client_id
  );
$$ language sql security definer set search_path = public;

-- ---- profiles ----
create policy "profiles: read own or admin reads all"
  on profiles for select
  using (id = auth.uid() or is_admin());

create policy "profiles: admin can update anyone, users can update self"
  on profiles for update
  using (id = auth.uid() or is_admin());

-- ---- clients ----
create policy "clients: admin full access"
  on clients for all
  using (is_admin())
  with check (is_admin());

create policy "clients: caregiver reads only assigned clients"
  on clients for select
  using (is_assigned_to_client(id));

-- ---- staff_certifications ----
create policy "certifications: admin full access"
  on staff_certifications for all
  using (is_admin())
  with check (is_admin());

create policy "certifications: caregiver reads own"
  on staff_certifications for select
  using (staff_id = auth.uid());

-- ---- assignments ----
create policy "assignments: admin full access"
  on assignments for all
  using (is_admin())
  with check (is_admin());

create policy "assignments: caregiver reads own"
  on assignments for select
  using (staff_id = auth.uid());

-- ---- shifts ----
create policy "shifts: admin full access"
  on shifts for all
  using (is_admin())
  with check (is_admin());

create policy "shifts: caregiver reads own shifts"
  on shifts for select
  using (staff_id = auth.uid());

-- ---- checklist_items ----
create policy "checklist_items: admin full access"
  on checklist_items for all
  using (is_admin())
  with check (is_admin());

create policy "checklist_items: caregiver reads items for assigned clients"
  on checklist_items for select
  using (is_assigned_to_client(client_id));

-- ---- checklist_completions ----
create policy "checklist_completions: admin full access"
  on checklist_completions for all
  using (is_admin())
  with check (is_admin());

create policy "checklist_completions: caregiver manages own visit's completions"
  on checklist_completions for all
  using (staff_id = auth.uid() and is_assigned_to_client(client_id))
  with check (staff_id = auth.uid() and is_assigned_to_client(client_id));

-- ---- visit_logs ----
create policy "visit_logs: admin full access"
  on visit_logs for all
  using (is_admin())
  with check (is_admin());

create policy "visit_logs: caregiver manages own visit logs"
  on visit_logs for all
  using (staff_id = auth.uid())
  with check (staff_id = auth.uid());
