-- =====================================================================
-- BAD CODER - 0002: instant registration, email blocklist, super admin
-- Additive migration. Run AFTER 0001_init.sql. Nothing is dropped.
-- =====================================================================

-- ---------- roles: add super_admin ----------
insert into public.roles (name, description)
values ('super_admin', 'Platform owner. Full control. Cannot be granted through the app.')
on conflict (name) do nothing;

-- Only super_admin passes the database-level admin check used by RLS policies.
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'super_admin' and status = 'active'
  );
$$;

-- ---------- email normalisation (mirrors lib/email.ts) ----------
create or replace function public.normalize_email(p_email text) returns text
language plpgsql immutable as $$
declare e text := lower(btrim(coalesce(p_email, ''))); local_part text; dom text;
begin
  if position('@' in e) = 0 then return e; end if;
  local_part := split_part(e, '@', 1);
  dom := split_part(e, '@', 2);
  if dom in ('gmail.com', 'googlemail.com') then
    local_part := replace(split_part(local_part, '+', 1), '.', '');
    dom := 'gmail.com';
  end if;
  return local_part || '@' || dom;
end; $$;

-- ---------- email_blocklist ----------
create table public.email_blocklist (
  id         uuid primary key default gen_random_uuid(),
  email      text not null check (char_length(email) between 3 and 254 and email = lower(email)),
  reason     text check (char_length(reason) <= 500),
  blocked_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index email_blocklist_email_uidx on public.email_blocklist(email);
create index email_blocklist_created_idx on public.email_blocklist(created_at desc);

create or replace function public.is_email_blocked(p_email text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.email_blocklist where email = public.normalize_email(p_email));
$$;

-- ---------- admin_activity_logs ----------
create table public.admin_activity_logs (
  id             bigint generated always as identity primary key,
  admin_id       uuid references public.profiles(id) on delete set null,
  action         text not null,
  target_user_id uuid,            -- no FK: must survive account deletion
  details        jsonb not null default '{}'::jsonb,
  created_at     timestamptz not null default now()
);
create index admin_activity_created_idx on public.admin_activity_logs(created_at desc);
create index admin_activity_target_idx on public.admin_activity_logs(target_user_id, created_at desc);
create index admin_activity_admin_idx on public.admin_activity_logs(admin_id, created_at desc);

alter table public.email_blocklist       enable row level security;
alter table public.admin_activity_logs   enable row level security;
create policy blocklist_admin_select on public.email_blocklist for select to authenticated using (public.is_admin());
create policy admin_logs_select on public.admin_activity_logs for select to authenticated using (public.is_admin());
-- no insert/update/delete policies: written only by the server (service role)

-- ---------- registration trigger: DB-level blocklist + registration switch ----------
-- This protects the database even if someone calls Supabase Auth directly with the public anon key.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare reg boolean; def bigint;
begin
  if public.is_email_blocked(new.email) then
    raise exception 'This email address is not allowed to register.';
  end if;
  select (value)::boolean into reg from system_settings where key = 'registration_enabled';
  if reg is false then
    raise exception 'Registration is currently disabled';
  end if;
  select (value)::bigint into def from system_settings where key = 'default_storage_bytes';

  insert into profiles (id, email, full_name, role)
  values (new.id, coalesce(new.email, ''), left(coalesce(new.raw_user_meta_data->>'full_name', ''), 120), 'user');
  insert into storage_limits (user_id, limit_bytes) values (new.id, coalesce(def, 1073741824));
  insert into storage_usage (user_id) values (new.id);
  return new;
end; $$;

-- ---------- real session revocation ----------
create or replace function public.revoke_user_sessions(p_user uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  delete from auth.sessions where user_id = p_user;                    -- cascades refresh tokens
  delete from auth.refresh_tokens where user_id = p_user::text;        -- belt and braces
end; $$;

-- Kill sessions of every existing account whose (normalised) email matches a newly blocked address.
create or replace function public.revoke_sessions_for_email(p_email text) returns integer
language plpgsql security definer set search_path = public, auth as $$
declare r record; n integer := 0;
begin
  for r in select id from public.profiles where public.normalize_email(email) = public.normalize_email(p_email) loop
    delete from auth.sessions where user_id = r.id;
    delete from auth.refresh_tokens where user_id = r.id::text;
    n := n + 1;
  end loop;
  return n;
end; $$;
revoke all on function public.revoke_sessions_for_email(text) from public, anon, authenticated;
grant execute on function public.revoke_sessions_for_email(text) to service_role;

-- ---------- bigger/new settings ----------
insert into public.system_settings (key, value) values
  ('site_description',        '"Store your files, organize your content, and share everything securely."'::jsonb),
  ('site_logo',               '""'::jsonb),     -- data URL (png/jpeg/webp/svg), uploaded from the admin panel
  ('site_favicon',            '""'::jsonb),
  ('color_primary',           '"#2F5BFF"'::jsonb),
  ('color_secondary',         '"#7C4DFF"'::jsonb),
  ('default_theme',           '"system"'::jsonb),
  ('hero_title',              '"Your Digital World, All in One Place."'::jsonb),
  ('hero_subtitle',           '"Store your files, organize your content, and share everything securely with BAD CODER."'::jsonb),
  ('footer_text',             '""'::jsonb),
  ('contact_phone',           '""'::jsonb),
  ('contact_address',         '""'::jsonb),
  ('uploads_enabled',         'true'::jsonb),
  ('multiple_upload_enabled', 'true'::jsonb),
  ('blocked_extensions',      '[]'::jsonb),
  ('public_sharing_enabled',  'true'::jsonb),
  ('private_sharing_enabled', 'true'::jsonb),
  ('downloads_enabled',       'true'::jsonb),
  ('share_require_expiry',    'false'::jsonb),
  ('share_max_expiry_days',   '0'::jsonb)
on conflict (key) do nothing;

-- ---------- lock down helper functions ----------
revoke all on function public.revoke_user_sessions(uuid) from public, anon, authenticated;
grant execute on function public.revoke_user_sessions(uuid) to service_role;
revoke all on function public.is_email_blocked(text) from public, anon, authenticated;
grant execute on function public.is_email_blocked(text) to service_role;

-- =====================================================================
-- Promote the OWNER (run once, in the SQL editor, after the owner has registered):
--   update public.profiles set role = 'super_admin' where lower(email) = lower('owner@example.com');
-- Also set OWNER_EMAIL=owner@example.com in the app environment. The app requires BOTH.
-- Any pre-existing 'admin' rows from 0001 lose admin access until promoted:
--   update public.profiles set role = 'user' where role = 'admin';   -- optional tidy-up
-- =====================================================================
