-- =====================================================================
-- BAD CODER - initial schema
-- Run in the Supabase SQL editor (or `supabase db push`).
-- Design rules:
--   * Quota-sensitive writes (files insert/delete, storage_usage) happen ONLY
--     through the SECURITY DEFINER functions below, callable by service_role.
--   * Clients (anon/authenticated) are limited by Row Level Security.
--   * Public registration can never create an admin: handle_new_user() always
--     writes role = 'user' and ignores any user-supplied metadata.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- roles ----------
create table public.roles (
  name        text primary key,
  description text not null
);
insert into public.roles (name, description) values
  ('user',  'Standard account'),
  ('admin', 'Legacy role, unused (superseded by super_admin in 0002)');

-- ---------- system_settings ----------
create table public.system_settings (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
insert into public.system_settings (key, value) values
  ('max_upload_bytes',      to_jsonb(209715200::bigint)),
  ('allowed_extensions',    '["pdf","doc","docx","txt","jpg","jpeg","png","webp","zip","rar","mp3","wav","ppt","pptx","xls","xlsx"]'::jsonb),
  ('registration_enabled',  'true'::jsonb),
  ('default_storage_bytes', to_jsonb(1073741824::bigint)),
  ('maintenance_mode',      'false'::jsonb),
  ('site_name',             '"BAD CODER"'::jsonb),
  ('site_tagline',          '"Your Digital World, All in One Place."'::jsonb),
  ('support_email',         '""'::jsonb),
  ('security',              '{"min_password_length":8,"share_password_min_length":6,"login_rate_limit_per_15m":10}'::jsonb);

-- ---------- profiles ----------
create table public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  email        text not null,
  full_name    text not null default '' check (char_length(full_name) <= 120),
  role         text not null default 'user' references public.roles(name),
  status       text not null default 'active' check (status in ('active','suspended')),
  can_upload   boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  last_seen_at timestamptz
);
create index profiles_role_idx on public.profiles(role);
create index profiles_created_idx on public.profiles(created_at desc);
create index profiles_email_idx on public.profiles(lower(email));

-- ---------- storage_limits / storage_usage ----------
create table public.storage_limits (
  user_id     uuid primary key references public.profiles(id) on delete cascade,
  limit_bytes bigint not null check (limit_bytes >= 0),
  updated_by  uuid,
  updated_at  timestamptz not null default now()
);

create table public.storage_usage (
  user_id        uuid primary key references public.profiles(id) on delete cascade,
  used_bytes     bigint not null default 0 check (used_bytes >= 0),
  reserved_bytes bigint not null default 0 check (reserved_bytes >= 0),
  file_count     integer not null default 0 check (file_count >= 0),
  updated_at     timestamptz not null default now()
);

-- ---------- folders ----------
create table public.folders (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  parent_id  uuid references public.folders(id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 120 and name !~ '[/\\]'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index folders_unique_name
  on public.folders(owner_id, coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name));
create index folders_owner_parent_idx on public.folders(owner_id, parent_id);

-- ---------- files ----------
create table public.files (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null references public.profiles(id) on delete cascade,
  folder_id    uuid references public.folders(id) on delete set null,
  name         text not null check (char_length(name) between 1 and 255 and name !~ '[/\\]'),
  ext          text not null,
  mime_type    text not null,
  size_bytes   bigint not null check (size_bytes > 0 and size_bytes <= 209715200),
  storage_key  text not null unique,
  upload_id    text,                       -- Legacy upload id column; unused by Supabase Storage
  status       text not null default 'pending' check (status in ('pending','ready')),
  is_favorite  boolean not null default false,
  deleted_at   timestamptz,                -- soft delete (trash)
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create unique index files_unique_name
  on public.files(owner_id, coalesce(folder_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name))
  where deleted_at is null;
create index files_owner_folder_idx on public.files(owner_id, folder_id) where deleted_at is null;
create index files_owner_created_idx on public.files(owner_id, created_at desc);
create index files_trash_idx on public.files(owner_id, deleted_at) where deleted_at is not null;
create index files_pending_idx on public.files(created_at) where status = 'pending';
create index files_name_trgm_idx on public.files(lower(name));

-- ---------- texts ----------
create table public.texts (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  title      text not null default 'Untitled' check (char_length(title) between 1 and 200),
  content    text not null default '' check (char_length(content) <= 1000000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index texts_owner_updated_idx on public.texts(owner_id, updated_at desc);

-- ---------- shares ----------
create table public.shares (
  id             uuid primary key default gen_random_uuid(),
  token          text not null unique check (char_length(token) >= 32),
  owner_id       uuid not null references public.profiles(id) on delete cascade,
  resource_type  text not null check (resource_type in ('file','text')),
  file_id        uuid references public.files(id) on delete cascade,
  text_id        uuid references public.texts(id) on delete cascade,
  mode           text not null check (mode in ('public','private')),
  password_hash  text,
  allow_download boolean not null default true,
  expires_at     timestamptz,
  revoked_at     timestamptz,
  view_count     integer not null default 0,
  download_count integer not null default 0,
  created_at     timestamptz not null default now(),
  constraint shares_target_chk check (
    (resource_type = 'file' and file_id is not null and text_id is null) or
    (resource_type = 'text' and text_id is not null and file_id is null)
  ),
  constraint shares_private_pw_chk check (mode = 'public' or password_hash is not null)
);
create index shares_owner_idx on public.shares(owner_id, created_at desc);
create index shares_file_idx on public.shares(file_id);
create index shares_text_idx on public.shares(text_id);

-- ---------- activity_logs ----------
create table public.activity_logs (
  id          bigint generated always as identity primary key,
  actor_id    uuid references public.profiles(id) on delete set null,
  action      text not null,
  target_type text,
  target_id   text,
  metadata    jsonb not null default '{}'::jsonb,
  ip          text,
  created_at  timestamptz not null default now()
);
create index activity_created_idx on public.activity_logs(created_at desc);
create index activity_actor_idx on public.activity_logs(actor_id, created_at desc);
create index activity_action_idx on public.activity_logs(action, created_at desc);

-- ---------- reports (abuse reports on shared links) ----------
create table public.reports (
  id          uuid primary key default gen_random_uuid(),
  share_id    uuid references public.shares(id) on delete set null,
  reason      text not null check (char_length(reason) between 1 and 80),
  details     text check (char_length(details) <= 2000),
  status      text not null default 'open' check (status in ('open','reviewed','dismissed')),
  reporter_ip text,
  resolved_by uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index reports_status_idx on public.reports(status, created_at desc);

-- ---------- contact_messages (landing page contact form) ----------
create table public.contact_messages (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) <= 120),
  email      text not null check (char_length(email) <= 254),
  message    text not null check (char_length(message) between 10 and 4000),
  ip         text,
  status     text not null default 'new' check (status in ('new','handled')),
  created_at timestamptz not null default now()
);
create index contact_created_idx on public.contact_messages(created_at desc);

-- ---------- rate_limits ----------
create table public.rate_limits (
  key          text not null,
  window_start timestamptz not null,
  count        integer not null default 0,
  primary key (key, window_start)
);

-- =====================================================================
-- Helper functions
-- =====================================================================
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and status = 'active'
  );
$$;

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;

create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
create trigger folders_touch  before update on public.folders  for each row execute function public.touch_updated_at();
create trigger files_touch    before update on public.files    for each row execute function public.touch_updated_at();
create trigger texts_touch    before update on public.texts    for each row execute function public.touch_updated_at();

-- Stop clients from editing privileged profile columns through RLS-permitted updates.
create or replace function public.protect_profile_columns() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(auth.role(), '') not in ('service_role') and current_user not in ('postgres','supabase_admin') then
    new.role       := old.role;
    new.status     := old.status;
    new.can_upload := old.can_upload;
    new.email      := old.email;
    new.id         := old.id;
  end if;
  return new;
end; $$;
create trigger profiles_protect before update on public.profiles
  for each row execute function public.protect_profile_columns();

-- Same protection for files: clients may only change name / folder / favorite / deleted_at.
create or replace function public.protect_file_columns() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(auth.role(), '') not in ('service_role') and current_user not in ('postgres','supabase_admin') then
    new.owner_id    := old.owner_id;
    new.size_bytes  := old.size_bytes;
    new.storage_key := old.storage_key;
    new.mime_type   := old.mime_type;
    new.ext         := old.ext;
    new.status      := old.status;
    new.upload_id   := old.upload_id;
  end if;
  return new;
end; $$;
create trigger files_protect before update on public.files
  for each row execute function public.protect_file_columns();

-- Prevent a folder from being moved into its own subtree / another user's folder.
create or replace function public.check_folder_parent() returns trigger
language plpgsql security definer set search_path = public as $$
declare cur uuid; depth int := 0;
begin
  if new.parent_id is null then return new; end if;
  if new.parent_id = new.id then raise exception 'Folder cannot contain itself'; end if;
  if not exists (select 1 from folders where id = new.parent_id and owner_id = new.owner_id) then
    raise exception 'Invalid parent folder';
  end if;
  cur := new.parent_id;
  while cur is not null loop
    depth := depth + 1;
    if depth > 12 then raise exception 'Folders are nested too deeply'; end if;
    if cur = new.id then raise exception 'Folder cannot be moved into its own subfolder'; end if;
    select parent_id into cur from folders where id = cur;
  end loop;
  return new;
end; $$;
create trigger folders_parent_check before insert or update of parent_id on public.folders
  for each row execute function public.check_folder_parent();

-- Files can only live in a folder owned by the same user.
create or replace function public.check_file_folder() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.folder_id is not null and not exists (
    select 1 from folders where id = new.folder_id and owner_id = new.owner_id
  ) then raise exception 'Invalid folder'; end if;
  return new;
end; $$;
create trigger files_folder_check before insert or update of folder_id on public.files
  for each row execute function public.check_file_folder();

-- New auth user -> profile + quota rows. ALWAYS role 'user'.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare reg boolean; def bigint;
begin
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
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- keep profile email in sync
create or replace function public.sync_profile_email() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update profiles set email = coalesce(new.email, '') where id = new.id;
  return new;
end; $$;
create trigger on_auth_user_email after update of email on auth.users
  for each row execute function public.sync_profile_email();

-- =====================================================================
-- Quota functions (service_role only). Row lock on storage_usage serialises
-- concurrent uploads per user, so parallel uploads cannot exceed the limit.
-- =====================================================================
create or replace function public.begin_upload(
  p_user uuid, p_folder uuid, p_name text, p_size bigint, p_mime text, p_ext text, p_key text
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  prof profiles; lim bigint; u storage_usage;
  base text; suffix text; candidate text; n int := 0; fid uuid;
begin
  select * into prof from profiles where id = p_user;
  if not found then return jsonb_build_object('status','no_user'); end if;
  if prof.status <> 'active' then return jsonb_build_object('status','suspended'); end if;
  if not prof.can_upload then return jsonb_build_object('status','upload_disabled'); end if;

  if p_folder is not null and not exists (select 1 from folders where id = p_folder and owner_id = p_user) then
    return jsonb_build_object('status','invalid_folder');
  end if;

  select * into u from storage_usage where user_id = p_user for update;   -- serialise
  select limit_bytes into lim from storage_limits where user_id = p_user;
  if u.used_bytes + u.reserved_bytes + p_size > coalesce(lim, 0) then
    return jsonb_build_object('status','quota_exceeded',
      'available', greatest(coalesce(lim,0) - u.used_bytes - u.reserved_bytes, 0));
  end if;

  -- duplicate filename handling: "name (1).ext"
  suffix    := coalesce(substring(p_name from '\.[^.]+$'), '');
  base      := left(p_name, char_length(p_name) - char_length(suffix));
  candidate := p_name;
  while exists (
    select 1 from files
    where owner_id = p_user and folder_id is not distinct from p_folder
      and lower(name) = lower(candidate) and deleted_at is null
  ) loop
    n := n + 1;
    candidate := base || ' (' || n || ')' || suffix;
  end loop;

  insert into files (owner_id, folder_id, name, ext, mime_type, size_bytes, storage_key, status)
  values (p_user, p_folder, candidate, p_ext, p_mime, p_size, p_key, 'pending')
  returning id into fid;

  update storage_usage set reserved_bytes = reserved_bytes + p_size, updated_at = now() where user_id = p_user;
  return jsonb_build_object('status','ok','file_id',fid,'name',candidate);
end; $$;

create or replace function public.finalize_upload(p_user uuid, p_file uuid, p_size bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform 1 from storage_usage where user_id = p_user for update;
  update files set status = 'ready', upload_id = null where id = p_file and owner_id = p_user and status = 'pending';
  if found then
    update storage_usage
      set reserved_bytes = greatest(reserved_bytes - p_size, 0),
          used_bytes     = used_bytes + p_size,
          file_count     = file_count + 1,
          updated_at     = now()
      where user_id = p_user;
  end if;
end; $$;

-- Cancel / fail a pending upload: drop the row and free the reservation.
create or replace function public.abort_upload(p_user uuid, p_file uuid) returns void
language plpgsql security definer set search_path = public as $$
declare sz bigint;
begin
  perform 1 from storage_usage where user_id = p_user for update;
  delete from files where id = p_file and owner_id = p_user and status = 'pending' returning size_bytes into sz;
  if found then
    update storage_usage set reserved_bytes = greatest(reserved_bytes - sz, 0), updated_at = now() where user_id = p_user;
  end if;
end; $$;

-- Permanently delete a READY file row and release used bytes.
create or replace function public.delete_file_row(p_user uuid, p_file uuid) returns void
language plpgsql security definer set search_path = public as $$
declare sz bigint;
begin
  perform 1 from storage_usage where user_id = p_user for update;
  delete from files where id = p_file and owner_id = p_user and status = 'ready' returning size_bytes into sz;
  if found then
    update storage_usage
      set used_bytes = greatest(used_bytes - sz, 0),
          file_count = greatest(file_count - 1, 0),
          updated_at = now()
      where user_id = p_user;
  end if;
end; $$;

-- Pending uploads older than p_hours: returns rows so the caller can delete Supabase Storage objects, then frees quota.
create or replace function public.reap_stale_uploads(p_hours int default 24)
returns table (file_id uuid, storage_key text, upload_id text)
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select f.id, f.owner_id, f.storage_key, f.upload_id from files f
           where f.status = 'pending' and f.created_at < now() - make_interval(hours => p_hours)
  loop
    perform public.abort_upload(r.owner_id, r.id);
    file_id := r.id; storage_key := r.storage_key; upload_id := r.upload_id;
    return next;
  end loop;
end; $$;

create or replace function public.rate_limit_hit(p_key text, p_window_seconds int, p_max int) returns boolean
language plpgsql security definer set search_path = public as $$
declare w timestamptz; c int;
begin
  w := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  insert into rate_limits (key, window_start, count) values (p_key, w, 1)
  on conflict (key, window_start) do update set count = rate_limits.count + 1
  returning count into c;
  return c <= p_max;
end; $$;

create or replace function public.admin_upload_stats(p_days int default 14)
returns table (day date, uploads bigint, bytes bigint)
language sql stable security definer set search_path = public as $$
  select d::date as day,
         count(f.id) as uploads,
         coalesce(sum(f.size_bytes), 0)::bigint as bytes
  from generate_series(current_date - (p_days - 1), current_date, interval '1 day') d
  left join files f on f.created_at::date = d::date and f.status = 'ready'
  group by d order by d;
$$;

-- Lock quota/maintenance functions down to the service role.
revoke all on function public.begin_upload(uuid,uuid,text,bigint,text,text,text) from public, anon, authenticated;
revoke all on function public.finalize_upload(uuid,uuid,bigint) from public, anon, authenticated;
revoke all on function public.abort_upload(uuid,uuid) from public, anon, authenticated;
revoke all on function public.delete_file_row(uuid,uuid) from public, anon, authenticated;
revoke all on function public.reap_stale_uploads(int) from public, anon, authenticated;
revoke all on function public.rate_limit_hit(text,int,int) from public, anon, authenticated;
revoke all on function public.admin_upload_stats(int) from public, anon, authenticated;
grant execute on function public.begin_upload(uuid,uuid,text,bigint,text,text,text) to service_role;
grant execute on function public.finalize_upload(uuid,uuid,bigint) to service_role;
grant execute on function public.abort_upload(uuid,uuid) to service_role;
grant execute on function public.delete_file_row(uuid,uuid) to service_role;
grant execute on function public.reap_stale_uploads(int) to service_role;
grant execute on function public.rate_limit_hit(text,int,int) to service_role;
grant execute on function public.admin_upload_stats(int) to service_role;

-- =====================================================================
-- Row Level Security
-- (service_role bypasses RLS; the app uses it only after its own server-side checks)
-- =====================================================================
alter table public.roles           enable row level security;
alter table public.profiles        enable row level security;
alter table public.storage_limits  enable row level security;
alter table public.storage_usage   enable row level security;
alter table public.folders         enable row level security;
alter table public.files           enable row level security;
alter table public.texts           enable row level security;
alter table public.shares          enable row level security;
alter table public.activity_logs   enable row level security;
alter table public.reports         enable row level security;
alter table public.system_settings enable row level security;
alter table public.rate_limits     enable row level security;   -- no policies: service role only
alter table public.contact_messages enable row level security;  -- inserts via API (service role); admins read
create policy contact_admin_select on public.contact_messages for select to authenticated using (public.is_admin());

create policy roles_read on public.roles for select to authenticated using (true);

create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy limits_select on public.storage_limits for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy usage_select on public.storage_usage for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

create policy folders_all on public.folders for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy folders_admin_select on public.folders for select to authenticated using (public.is_admin());

-- files: read/update own; NO insert/delete policy (uploads and permanent deletes go through quota functions)
create policy files_select_own on public.files for select to authenticated
  using (owner_id = auth.uid() and status = 'ready');
create policy files_update_own on public.files for update to authenticated
  using (owner_id = auth.uid() and status = 'ready') with check (owner_id = auth.uid());
create policy files_admin_select on public.files for select to authenticated using (public.is_admin());

create policy texts_all on public.texts for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy shares_select_own on public.shares for select to authenticated
  using (owner_id = auth.uid() or public.is_admin());

create policy logs_admin_select on public.activity_logs for select to authenticated using (public.is_admin());
create policy reports_admin_select on public.reports for select to authenticated using (public.is_admin());
create policy settings_admin_select on public.system_settings for select to authenticated using (public.is_admin());

-- =====================================================================
-- Bootstrap the FIRST admin (after you registered normally and verified email):
--   update public.profiles set role = 'admin' where email = 'you@example.com';
-- Run it in the SQL editor; there is intentionally no public path to do this.
-- =====================================================================
