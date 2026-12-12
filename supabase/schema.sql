-- Fort McKay First Nation — Gym Management schema
create extension if not exists "pgcrypto";

-- MEMBERS ---------------------------------------------------------------
create table if not exists public.members (
  id                uuid primary key default gen_random_uuid(),
  first_name        text not null,
  last_name         text not null,
  phone             text not null,
  email             text,
  membership_status text not null default 'active'
                    check (membership_status in ('active','paused','inactive')),
  member_id         text unique,
  date_of_birth     date,
  address           text,
  medical_info      text,
  has_consent       bool not null default true,
  created_at        timestamptz not null default now()
);

create index if not exists members_first_name_idx on public.members (lower(first_name));
create index if not exists members_last_name_idx  on public.members (lower(last_name));
create index if not exists members_member_id_idx  on public.members (member_id);
create index if not exists members_phone_idx      on public.members (phone);

-- ATTENDANCE ------------------------------------------------------------
create table if not exists public.attendance (
  id        uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,
  check_in  timestamptz not null default now(),
  check_out timestamptz
);

create index if not exists attendance_member_idx   on public.attendance (member_id);
create index if not exists attendance_check_in_idx on public.attendance (check_in desc);
-- current occupancy = rows where check_out is null
create index if not exists attendance_open_idx on public.attendance (member_id)
  where check_out is null;
-- a member can only have one open session at a time
create unique index if not exists attendance_one_open_per_member
  on public.attendance (member_id) where check_out is null;

-- CLASSES ---------------------------------------------------------------
create table if not exists public.classes (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null default 'gym' check (kind in ('gym','golf')),
  name       text not null,
  instructor text not null,
  date       date not null,
  start_time time not null,
  end_time   time not null,
  capacity   int  not null check (capacity > 0),
  created_at timestamptz not null default now(),
  check (end_time > start_time),
  -- golf simulator: max 4 players, 9 holes = 2 h, 18 holes = 4 h
  constraint classes_golf_rules_check check (
    kind <> 'golf'
    or (
      capacity <= 4
      and (end_time - start_time) in (interval '2 hours', interval '4 hours')
    )
  )
);

create index if not exists classes_date_idx on public.classes (date, start_time);
create index if not exists classes_kind_date_idx on public.classes (kind, date, start_time);

-- RESERVATIONS ----------------------------------------------------------
create table if not exists public.reservations (
  id         uuid primary key default gen_random_uuid(),
  class_id   uuid not null references public.classes (id) on delete cascade,
  name       text not null,
  phone      text not null,
  email      text not null,
  status     text not null default 'confirmed'
             check (status in ('confirmed','cancelled')),
  created_at timestamptz not null default now()
);

create index if not exists reservations_class_idx on public.reservations (class_id);

-- CONSENTS (waiver acceptance) -------------------------------------------
-- Immutable snapshot of what the member accepted: the data they signed
-- with, plus which waiver text version, so the PDF can be regenerated
-- identically at any time even if the waiver wording changes later.
create table if not exists public.consents (
  id          uuid primary key default gen_random_uuid(),
  member_id   uuid not null references public.members (id) on delete cascade,
  accepted_at timestamptz not null default now()
);

create index if not exists consents_member_idx on public.consents (member_id);

-- CAPACITY-SAFE PUBLIC RESERVATION --------------------------------------
-- Locks the class row so two simultaneous requests cannot overbook.
create or replace function public.reserve_class(
  p_class_id uuid,
  p_name     text,
  p_phone    text,
  p_email    text
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_capacity int;
  v_date     date;
  v_start    time;
  v_taken    int;
begin
  select capacity, date, start_time into v_capacity, v_date, v_start
    from classes where id = p_class_id for update;

  if v_capacity is null then
    raise exception 'CLASS_NOT_FOUND';
  end if;

  if (v_date + v_start) < (now() at time zone 'America/Edmonton') then
    raise exception 'CLASS_PAST';
  end if;

  if exists (
    select 1 from reservations
     where class_id = p_class_id
       and status = 'confirmed'
       and lower(trim(email)) = lower(trim(p_email))
  ) then
    raise exception 'ALREADY_RESERVED';
  end if;

  select count(*) into v_taken
    from reservations
   where class_id = p_class_id and status = 'confirmed';

  if v_taken >= v_capacity then
    raise exception 'CLASS_FULL';
  end if;

  insert into reservations (class_id, name, phone, email)
  values (p_class_id, trim(p_name), trim(p_phone), lower(trim(p_email)));
end;
$$;

-- ROW LEVEL SECURITY ----------------------------------------------------
alter table public.members     enable row level security;
alter table public.attendance  enable row level security;
alter table public.classes     enable row level security;
alter table public.reservations enable row level security;
alter table public.consents    enable row level security;

-- Staff (any authenticated user) manages everything.
create policy "staff manage members" on public.members
  for all to authenticated using (true) with check (true);

create policy "staff manage attendance" on public.attendance
  for all to authenticated using (true) with check (true);

create policy "staff manage classes" on public.classes
  for all to authenticated using (true) with check (true);

create policy "staff read reservations" on public.reservations
  for select to authenticated using (true);

create policy "staff manage reservations" on public.reservations
  for all to authenticated using (true) with check (true);

create policy "staff manage consents" on public.consents
  for all to authenticated using (true) with check (true);

-- Public portal: read the schedule only. Reservations go through
-- reserve_class(), which is security definer, so no public insert policy.
create policy "public read classes" on public.classes
  for select to anon using (true);

grant execute on function public.reserve_class(uuid, text, text, text) to anon, authenticated;

-- Reservation counts are needed publicly for "spots left" without exposing
-- personal data — expose an aggregate view instead of the table.
create or replace view public.class_availability as
  select c.id as class_id,
         c.capacity,
         count(r.id) filter (where r.status = 'confirmed') as reserved
    from classes c
    left join reservations r on r.class_id = c.id
   group by c.id, c.capacity;

grant select on public.class_availability to anon, authenticated;

-- Realtime for live occupancy
alter publication supabase_realtime add table public.attendance;

-- Golf integration, mirrored from migration 0008.
begin;

create schema if not exists golf_private;
revoke all on schema golf_private from public, anon, authenticated;
create extension if not exists btree_gist;

create type public.golf_reservation_status as enum (
  'confirmed', 'in_progress', 'completed', 'cancelled', 'no_show'
);

create function golf_private.round_minutes(p_holes integer)
returns integer language sql immutable strict set search_path = ''
as $$ select case p_holes when 9 then 90 when 18 then 180 end $$;

-- The province kept UTC-06 on 2026-11-01. Use a fixed zone only on hosts
-- whose tzdata still predicts a winter UTC-07 offset for Edmonton.
create function golf_private.edmonton_zone(p_day date)
returns text language sql stable strict set search_path = '' as $$
  select case when p_day >= date '2026-11-01'
    and (timestamptz '2026-12-01 18:00:00+00' at time zone 'America/Edmonton') <> timestamp '2026-12-01 12:00:00'
    then 'Etc/GMT+6' else 'America/Edmonton' end
$$;

create function golf_private.edmonton_instant(p_local timestamp)
returns timestamptz language sql stable strict set search_path = ''
as $$ select p_local at time zone golf_private.edmonton_zone(p_local::date) $$;

create function golf_private.edmonton_local(p_instant timestamptz)
returns timestamp language sql stable strict set search_path = ''
as $$
  select p_instant at time zone golf_private.edmonton_zone((p_instant at time zone 'Etc/GMT+6')::date)
$$;

create function golf_private.operating_hours()
returns table (opens time, closes time, step interval)
language sql immutable set search_path = ''
as $$ select time '08:00', time '22:00', interval '1 hour 45 minutes' $$;

create function public.is_golf_admin()
returns boolean language sql stable set search_path = ''
as $$ select coalesce(auth.jwt() -> 'app_metadata' ->> 'role' = 'admin', false) $$;

create table public.golf_members (
  id uuid primary key default gen_random_uuid(),
  first_name text not null check (char_length(first_name) between 1 and 120 and first_name = btrim(first_name)),
  last_name text not null check (char_length(last_name) between 1 and 120 and last_name = btrim(last_name)),
  phone text not null check (
    char_length(phone) <= 40
    and phone ~ '^[+]?[0-9(][0-9(). -]*$'
    and length(regexp_replace(phone, '[^0-9]', '', 'g')) between 7 and 15
  ),
  email text not null check (
    email = lower(btrim(email)) and char_length(email) <= 254
    and email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
  ),
  created_at timestamptz not null default now()
);

create table public.resources (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  description text,
  capacity integer not null check (capacity > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.resources (name, capacity)
select 'Bay 1 (Main)', 4
where not exists (select 1 from public.resources where lower(btrim(name)) = 'bay 1 (main)');

create table public.golf_reservations (
  id uuid primary key default gen_random_uuid(),
  golf_member_id uuid not null references public.golf_members(id) on delete restrict,
  resource_id uuid not null references public.resources(id) on delete restrict,
  name text not null check (btrim(name) <> ''),
  phone text not null check (btrim(phone) <> ''),
  email text not null check (btrim(email) <> ''),
  players_count integer not null check (players_count between 1 and 4),
  holes_count integer not null check (holes_count in (9, 18)),
  start_at timestamptz not null,
  end_at timestamptz not null,
  status public.golf_reservation_status not null default 'confirmed',
  source text not null check (source in ('public', 'admin')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  cancelled_at timestamptz,
  constraint golf_reservations_valid_interval check (isfinite(start_at) and isfinite(end_at) and end_at > start_at),
  constraint valid_golf_round_duration check (
    end_at - start_at = make_interval(mins => golf_private.round_minutes(holes_count))
  ),
  constraint golf_reservations_public_creator check (source <> 'public' or created_by is null),
  constraint golf_reservations_cancellation check ((status = 'cancelled') = (cancelled_at is not null)),
  constraint golf_reservations_no_overlap exclude using gist (
    resource_id with =, tstzrange(start_at, end_at, '[)') with &&
  ) where (status in ('confirmed', 'in_progress', 'completed'))
);

create index golf_members_name_idx on public.golf_members (first_name, last_name, id);
create index golf_reservations_date_idx on public.golf_reservations (start_at);
create index golf_reservations_member_history_idx on public.golf_reservations (golf_member_id, start_at desc);
create index golf_reservations_resource_idx on public.golf_reservations (resource_id);
create index golf_reservations_creator_idx on public.golf_reservations (created_by) where created_by is not null;

-- Preserve the exact legacy rows separately. Old rounds were 120/240 minutes
-- and could have multiple bookings, so they cannot be mapped to exclusive rounds.
create table golf_private.legacy_classes (
  id uuid primary key,
  resource_id uuid not null references public.resources(id) on delete restrict,
  occupied_during tstzrange not null,
  blocks_booking boolean not null,
  original jsonb not null
);
create table golf_private.legacy_reservations (
  id uuid primary key,
  class_id uuid not null references golf_private.legacy_classes(id) on delete restrict,
  original jsonb not null
);
create index golf_legacy_occupied_idx on golf_private.legacy_classes
  using gist (resource_id, occupied_during) where blocks_booking;
create index golf_legacy_class_idx on golf_private.legacy_reservations (class_id);

lock table public.classes, public.reservations in share row exclusive mode;
-- Some projects installed the original Gym schema directly from the SQL Editor.
alter table public.classes add column if not exists kind text not null default 'gym';

insert into golf_private.legacy_classes (id, resource_id, occupied_during, blocks_booking, original)
select c.id,
       (select id from public.resources where name = 'Bay 1 (Main)'),
       tstzrange(golf_private.edmonton_instant(c.date + c.start_time),
                 golf_private.edmonton_instant(c.date + c.end_time), '[)'),
       exists (select 1 from public.reservations r where r.class_id = c.id and r.status = 'confirmed'),
       to_jsonb(c)
from public.classes c where c.kind = 'golf';

insert into golf_private.legacy_reservations (id, class_id, original)
select r.id, r.class_id, to_jsonb(r)
from public.reservations r join golf_private.legacy_classes c on c.id = r.class_id;

do $$
begin
  if exists (
    select 1 from public.classes c
    left join golf_private.legacy_classes a on a.id = c.id
    where c.kind = 'golf' and a.original is distinct from to_jsonb(c)
  ) or exists (
    select 1 from public.reservations r join public.classes c on c.id = r.class_id
    left join golf_private.legacy_reservations a on a.id = r.id
    where c.kind = 'golf' and a.original is distinct from to_jsonb(r)
  ) then
    raise exception 'GOLF_LEGACY_ARCHIVE_MISMATCH';
  end if;
end $$;

delete from public.reservations r using golf_private.legacy_classes a where r.class_id = a.id;
delete from public.classes c using golf_private.legacy_classes a where c.id = a.id;
drop trigger if exists golf_prevent_overlap on public.classes;
drop function if exists public.golf_prevent_overlap();
drop function if exists public.my_golf_reservations(text, text);
drop function if exists public.cancel_my_golf_reservation(uuid, text, text);
drop function if exists public.move_my_golf_reservation(uuid, text, text, uuid);
drop function if exists public.admin_move_golf_reservation(uuid, uuid);
alter table public.classes drop constraint if exists classes_golf_rules_check;
alter table public.classes drop constraint if exists classes_kind_check;
alter table public.classes add constraint classes_kind_check check (kind = 'gym');

-- Public writes are throttled by normalized phone and email in the transaction.
create table golf_private.booking_quota (
  contact_hash bytea not null,
  window_start timestamptz not null,
  count integer not null,
  primary key (contact_hash, window_start)
);
create index golf_booking_quota_window_idx on golf_private.booking_quota (window_start);

create function golf_private.consume_booking_quota(p_phone text, p_email text)
returns void language plpgsql set search_path = '' as $$
declare
  v_key bytea;
  v_window timestamptz := date_trunc('hour', now(), 'UTC');
  v_count integer;
begin
  -- Fixed order avoids deadlocks when two bookings share contact details.
  for v_key in
    select hash from (values
      (sha256(convert_to('phone:' || regexp_replace(p_phone, '[^0-9]', '', 'g'), 'UTF8'))),
      (sha256(convert_to('email:' || lower(btrim(p_email)), 'UTF8')))
    ) as keys(hash) order by hash
  loop
    insert into golf_private.booking_quota as quota (contact_hash, window_start, count)
    values (v_key, v_window, 1)
    on conflict (contact_hash, window_start) do update set count = quota.count + 1
    where quota.count < 6
    returning count into v_count;
    if v_count is null then raise exception 'GOLF_RATE_LIMIT'; end if;
  end loop;
end $$;

create function golf_private.normalize_member()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.first_name := btrim(new.first_name);
  new.last_name := btrim(new.last_name);
  new.phone := btrim(new.phone);
  new.email := lower(btrim(new.email));
  return new;
end $$;

create trigger normalize_golf_member before insert or update on public.golf_members
  for each row execute function golf_private.normalize_member();

create function golf_private.check_reservation()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_hours record;
  v_start timestamp;
  v_end timestamp;
  v_resource public.resources;
begin
  if tg_op = 'UPDATE' then
    new.updated_at := clock_timestamp();
    if old.status is distinct from new.status then
      if not (
        (old.status = 'confirmed' and new.status in ('in_progress', 'cancelled', 'no_show')) or
        (old.status = 'in_progress' and new.status = 'completed')
      ) then
        raise exception 'GOLF_INVALID_TRANSITION';
      end if;
      if new.status = 'cancelled' then new.cancelled_at := clock_timestamp(); end if;
    end if;
    if row(old.resource_id, old.start_at, old.end_at, old.holes_count, old.players_count)
       is not distinct from row(new.resource_id, new.start_at, new.end_at, new.holes_count, new.players_count)
    then return new; end if;
    if old.status <> 'confirmed' then raise exception 'GOLF_INVALID_TRANSITION'; end if;
  end if;

  if new.players_count is null or new.players_count not between 1 and 4 then
    raise exception 'GOLF_INVALID_PLAYERS';
  end if;
  if new.holes_count is null or new.holes_count not in (9, 18) then
    raise exception 'GOLF_INVALID_HOLES';
  end if;
  if new.start_at is null or not isfinite(new.start_at) then raise exception 'GOLF_INVALID_TIME'; end if;

  select * into v_resource from public.resources where id = new.resource_id for share;
  if not found then raise exception 'GOLF_RESOURCE_NOT_FOUND'; end if;
  if not v_resource.is_active then raise exception 'GOLF_RESOURCE_INACTIVE'; end if;
  if new.players_count > v_resource.capacity then raise exception 'GOLF_INVALID_PLAYERS'; end if;

  select * into v_hours from golf_private.operating_hours();
  v_start := golf_private.edmonton_local(new.start_at);
  v_end := golf_private.edmonton_local(new.end_at);
  if v_start::date <> v_end::date or v_start::time < v_hours.opens or v_end::time > v_hours.closes
     or mod(extract(epoch from v_start::time - v_hours.opens), extract(epoch from v_hours.step)) <> 0 then
    raise exception 'GOLF_OUTSIDE_HOURS';
  end if;
  if exists (
    select 1 from golf_private.legacy_classes c
    where c.resource_id = new.resource_id and c.blocks_booking
      and c.occupied_during && tstzrange(new.start_at, new.end_at, '[)')
  ) then raise exception 'GOLF_TIME_TAKEN'; end if;
  return new;
end $$;

create trigger check_golf_reservation before insert or update on public.golf_reservations
  for each row execute function golf_private.check_reservation();

alter table public.golf_members enable row level security;
alter table public.golf_reservations enable row level security;
alter table public.resources enable row level security;
revoke all on public.golf_members, public.golf_reservations, public.resources from public, anon, authenticated;
grant select on public.golf_members, public.golf_reservations, public.resources to authenticated;
grant insert (first_name, last_name, phone, email), update (first_name, last_name, phone, email)
  on public.golf_members to authenticated;
grant insert (name, description, capacity, is_active), update (name, description, capacity, is_active)
  on public.resources to authenticated;

create policy golf_staff_read_members on public.golf_members for select to authenticated using (public.is_golf_admin());
create policy golf_staff_add_members on public.golf_members for insert to authenticated with check (public.is_golf_admin());
create policy golf_staff_update_members on public.golf_members for update to authenticated
  using (public.is_golf_admin()) with check (public.is_golf_admin());
create policy golf_staff_read_bookings on public.golf_reservations for select to authenticated using (public.is_golf_admin());
create policy golf_staff_read_resources on public.resources for select to authenticated using (public.is_golf_admin());
create policy golf_staff_add_resources on public.resources for insert to authenticated with check (public.is_golf_admin());
create policy golf_staff_update_resources on public.resources for update to authenticated
  using (public.is_golf_admin()) with check (public.is_golf_admin());

create function public.list_golf_resources(p_id uuid default null)
returns table (id uuid, name text, description text, capacity integer)
language sql stable security definer set search_path = '' as $$
  select r.id, r.name, r.description, r.capacity
  from public.resources r where r.is_active and (p_id is null or r.id = p_id)
  order by r.name, r.id
$$;

create function public.admin_search_golf_members(p_search text)
returns setof public.golf_members language sql stable set search_path = '' as $$
  select m.* from public.golf_members m
  cross join lateral (select lower(left(btrim(coalesce(p_search, '')), 120)) as term) s
  cross join lateral (select regexp_replace(s.term, '[^0-9]', '', 'g') as digits) p
  where strpos(lower(m.first_name || ' ' || m.last_name), s.term) > 0
     or strpos(m.email, s.term) > 0
     or strpos(m.phone, s.term) > 0
     or (s.term ~ '^[+0-9() .-]+$' and p.digits <> ''
         and strpos(regexp_replace(m.phone, '[^0-9]', '', 'g'), p.digits) > 0)
  order by m.first_name, m.last_name, m.id
$$;

create function public.golf_availability(
  p_date date, p_resource_id uuid, p_holes_count integer, p_players_count integer, p_exclude_id uuid default null
)
returns table (start_at timestamptz, end_at timestamptz, state text)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_hours record;
  v_duration integer := golf_private.round_minutes(p_holes_count);
  v_resource public.resources;
begin
  if p_exclude_id is not null and not public.is_golf_admin() then raise exception 'GOLF_UNAUTHORIZED'; end if;
  if p_date is null or not isfinite(p_date) then raise exception 'GOLF_INVALID_TIME'; end if;
  if v_duration is null then raise exception 'GOLF_INVALID_HOLES'; end if;
  if p_players_count is null or p_players_count not between 1 and 4 then raise exception 'GOLF_INVALID_PLAYERS'; end if;
  select * into v_resource from public.resources r where r.id = p_resource_id;
  if not found or not v_resource.is_active then raise exception 'GOLF_RESOURCE_INACTIVE'; end if;
  select * into v_hours from golf_private.operating_hours();
  return query
  select slot.at, finish.at,
    case when slot.at < now() or p_players_count > v_resource.capacity then 'unavailable'
         when finish.at > golf_private.edmonton_instant(p_date + v_hours.closes) then 'insufficient_time'
         when exists (
           select 1 from public.golf_reservations r
           where r.resource_id = p_resource_id and r.id is distinct from p_exclude_id
             and r.status in ('confirmed', 'in_progress', 'completed')
             and tstzrange(r.start_at, r.end_at, '[)') && tstzrange(slot.at, finish.at, '[)')
         ) or exists (
           select 1 from golf_private.legacy_classes c
           where c.resource_id = p_resource_id and c.blocks_booking
             and c.occupied_during && tstzrange(slot.at, finish.at, '[)')
         ) then 'reserved'
         else 'available'
    end
  from generate_series(p_date + v_hours.opens, p_date + v_hours.closes - v_hours.step, v_hours.step) as local_slot(at)
  cross join lateral (select golf_private.edmonton_instant(local_slot.at) as at) slot
  cross join lateral (select slot.at + make_interval(mins => v_duration) as at) finish
  order by slot.at;
end $$;

create function golf_private.create_booking(
  p_resource_id uuid, p_start_at timestamptz, p_holes_count integer, p_players_count integer,
  p_source text, p_member_id uuid, p_first_name text, p_last_name text, p_phone text, p_email text
)
returns uuid language plpgsql set search_path = '' as $$
declare
  v_member public.golf_members;
  v_id uuid;
begin
  if p_holes_count is null or p_holes_count not in (9, 18) then raise exception 'GOLF_INVALID_HOLES'; end if;
  if p_start_at is null or not isfinite(p_start_at) then raise exception 'GOLF_INVALID_TIME'; end if;
  if p_source = 'public' and p_start_at < now() then raise exception 'GOLF_TIME_PAST'; end if;
  if p_member_id is null then
    begin
      insert into public.golf_members (first_name, last_name, phone, email)
      values (p_first_name, p_last_name, p_phone, p_email)
      returning * into v_member;
    exception when check_violation or not_null_violation then
      raise exception 'GOLF_INVALID_CONTACT';
    end;
  else
    select * into v_member from public.golf_members where id = p_member_id;
    if not found then raise exception 'GOLF_MEMBER_NOT_FOUND'; end if;
  end if;

  if p_source = 'public' then
    perform golf_private.consume_booking_quota(v_member.phone, v_member.email);
  end if;

  insert into public.golf_reservations (
    golf_member_id, resource_id, name, phone, email,
    players_count, holes_count, start_at, end_at, source, created_by
  )
  values (
    v_member.id, p_resource_id, v_member.first_name || ' ' || v_member.last_name, v_member.phone, v_member.email,
    p_players_count, p_holes_count, p_start_at,
    p_start_at + make_interval(mins => golf_private.round_minutes(p_holes_count)),
    p_source, case when p_source = 'admin' then auth.uid() end
  ) returning id into v_id;
  return v_id;
end $$;

create function public.create_golf_reservation(
  p_resource_id uuid, p_start_at timestamptz, p_holes_count integer, p_players_count integer,
  p_first_name text, p_last_name text, p_phone text, p_email text
)
returns uuid language sql security definer set search_path = '' as $$
  select golf_private.create_booking(p_resource_id, p_start_at, p_holes_count, p_players_count,
    'public', null, p_first_name, p_last_name, p_phone, p_email)
$$;

create function public.admin_create_golf_reservation(
  p_resource_id uuid, p_start_at timestamptz, p_holes_count integer, p_players_count integer,
  p_member_id uuid default null, p_first_name text default null, p_last_name text default null,
  p_phone text default null, p_email text default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_golf_admin() or auth.uid() is null then raise exception 'GOLF_UNAUTHORIZED'; end if;
  return golf_private.create_booking(p_resource_id, p_start_at, p_holes_count, p_players_count,
    'admin', p_member_id, p_first_name, p_last_name, p_phone, p_email);
end $$;

create function public.admin_update_golf_reservation(
  p_id uuid, p_updated_at timestamptz, p_resource_id uuid, p_start_at timestamptz,
  p_holes_count integer, p_players_count integer
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_golf_admin() then raise exception 'GOLF_UNAUTHORIZED'; end if;
  if p_holes_count is null or p_holes_count not in (9, 18) then raise exception 'GOLF_INVALID_HOLES'; end if;
  update public.golf_reservations set
    resource_id = p_resource_id, start_at = p_start_at,
    end_at = p_start_at + make_interval(mins => golf_private.round_minutes(p_holes_count)),
    holes_count = p_holes_count, players_count = p_players_count
  where id = p_id and status = 'confirmed' and updated_at = p_updated_at;
  if not found then raise exception 'GOLF_BOOKING_CHANGED'; end if;
end $$;

create function public.admin_set_golf_reservation_status(
  p_id uuid, p_updated_at timestamptz, p_status public.golf_reservation_status
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_golf_admin() then raise exception 'GOLF_UNAUTHORIZED'; end if;
  if p_status is null then raise exception 'GOLF_INVALID_TRANSITION'; end if;
  update public.golf_reservations set status = p_status
  where id = p_id and updated_at = p_updated_at;
  if not found then raise exception 'GOLF_BOOKING_CHANGED'; end if;
end $$;

create function public.admin_golf_reservations_on_date(p_date date)
returns setof public.golf_reservations language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_golf_admin() then raise exception 'GOLF_UNAUTHORIZED'; end if;
  if p_date is null or not isfinite(p_date) then raise exception 'GOLF_INVALID_TIME'; end if;
  return query select r.* from public.golf_reservations r
    where r.start_at >= golf_private.edmonton_instant(p_date::timestamp)
      and r.start_at < golf_private.edmonton_instant((p_date + 1)::timestamp)
    order by r.start_at, r.id;
end $$;

revoke execute on all functions in schema golf_private from public, anon, authenticated;
revoke execute on function public.is_golf_admin(),
  public.list_golf_resources(uuid), public.golf_availability(date, uuid, integer, integer, uuid),
  public.admin_search_golf_members(text),
  public.create_golf_reservation(uuid, timestamptz, integer, integer, text, text, text, text),
  public.admin_create_golf_reservation(uuid, timestamptz, integer, integer, uuid, text, text, text, text),
  public.admin_update_golf_reservation(uuid, timestamptz, uuid, timestamptz, integer, integer),
  public.admin_set_golf_reservation_status(uuid, timestamptz, public.golf_reservation_status),
  public.admin_golf_reservations_on_date(date) from public, anon, authenticated;
grant execute on function public.list_golf_resources(uuid), public.golf_availability(date, uuid, integer, integer, uuid),
  public.create_golf_reservation(uuid, timestamptz, integer, integer, text, text, text, text) to anon, authenticated;
grant execute on function public.is_golf_admin(),
  public.admin_search_golf_members(text),
  public.admin_create_golf_reservation(uuid, timestamptz, integer, integer, uuid, text, text, text, text),
  public.admin_update_golf_reservation(uuid, timestamptz, uuid, timestamptz, integer, integer),
  public.admin_set_golf_reservation_status(uuid, timestamptz, public.golf_reservation_status),
  public.admin_golf_reservations_on_date(date) to authenticated;

commit;

-- Shared admin access, mirrored from migration 0009.
create or replace function public.is_golf_admin()
returns boolean language sql stable set search_path = ''
as $$
  select auth.uid() is not null
    and coalesce(auth.jwt() ->> 'role' = 'authenticated', false)
$$;

-- Reuse Golf members by email, mirrored from migration 0011.
begin;

create index if not exists golf_members_booking_email_idx
  on public.golf_members (email, created_at, id);

create or replace function golf_private.create_booking(
  p_resource_id uuid, p_start_at timestamptz, p_holes_count integer, p_players_count integer,
  p_source text, p_member_id uuid, p_first_name text, p_last_name text, p_phone text, p_email text
)
returns uuid language plpgsql set search_path = '' as $$
declare
  v_member public.golf_members;
  v_id uuid;
  v_first_name text := btrim(p_first_name);
  v_last_name text := btrim(p_last_name);
  v_phone text := btrim(p_phone);
  v_email text := lower(btrim(p_email));
begin
  if p_holes_count is null or p_holes_count not in (9, 18) then raise exception 'GOLF_INVALID_HOLES'; end if;
  if p_start_at is null or not isfinite(p_start_at) then raise exception 'GOLF_INVALID_TIME'; end if;
  if p_source = 'public' and p_start_at < now() then raise exception 'GOLF_TIME_PAST'; end if;
  if p_member_id is null then
    if v_first_name is null or char_length(v_first_name) not between 1 and 120
      or v_last_name is null or char_length(v_last_name) not between 1 and 120
      or v_phone is null or char_length(v_phone) > 40 or v_phone !~ '^[+]?[0-9(][0-9(). -]*$'
      or length(regexp_replace(v_phone, '[^0-9]', '', 'g')) not between 7 and 15
      or v_email is null or char_length(v_email) > 254
      or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    then raise exception 'GOLF_INVALID_CONTACT'; end if;

    -- Serialize lookups and inserts from reservations for the same normalized email.
    perform pg_advisory_xact_lock(hashtextextended('golf-member-email:' || v_email, 0));
    select * into v_member
    from public.golf_members
    where email = v_email
    order by created_at, id
    limit 1;
    if not found then
      insert into public.golf_members (first_name, last_name, phone, email)
      values (v_first_name, v_last_name, v_phone, v_email)
      returning * into v_member;
    end if;
  else
    select * into v_member from public.golf_members where id = p_member_id;
    if not found then raise exception 'GOLF_MEMBER_NOT_FOUND'; end if;
    v_first_name := v_member.first_name;
    v_last_name := v_member.last_name;
    v_phone := v_member.phone;
    v_email := v_member.email;
  end if;

  if p_source = 'public' then
    perform golf_private.consume_booking_quota(v_phone, v_email);
  end if;

  insert into public.golf_reservations (
    golf_member_id, resource_id, name, phone, email,
    players_count, holes_count, start_at, end_at, source, created_by
  )
  values (
    v_member.id, p_resource_id, v_first_name || ' ' || v_last_name, v_phone, v_email,
    p_players_count, p_holes_count, p_start_at,
    p_start_at + make_interval(mins => golf_private.round_minutes(p_holes_count)),
    p_source, case when p_source = 'admin' then auth.uid() end
  ) returning id into v_id;
  return v_id;
end $$;

commit;

-- Gym booking confirmation details, mirrored from migration 0013.
begin;

-- Return only rows created by this call. Anonymous callers still cannot read
-- existing reservations. Both entry points use the same class lock and checks.
create or replace function public.reserve_class_with_confirmation(
  p_class_id uuid, p_name text, p_phone text, p_email text
)
returns table (
  reservation_id uuid, name text, email text, class_name text, instructor text,
  class_date date, class_start_time time, class_end_time time
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_class public.classes;
begin
  select c.* into v_class from public.classes c
  where c.id = p_class_id and c.kind = 'gym'
  for update;

  if not found then
    raise exception 'CLASS_NOT_FOUND';
  end if;

  if (v_class.date + v_class.start_time) < (now() at time zone 'America/Edmonton') then
    raise exception 'CLASS_PAST';
  end if;

  if exists (
    select 1 from public.reservations r
    where r.class_id = p_class_id and r.status = 'confirmed'
      and lower(trim(r.email)) = lower(trim(p_email))
  ) then
    raise exception 'ALREADY_RESERVED';
  end if;

  if (select count(*) from public.reservations r
      where r.class_id = p_class_id and r.status = 'confirmed') >= v_class.capacity then
    raise exception 'CLASS_FULL';
  end if;

  return query
  insert into public.reservations as r (class_id, name, phone, email)
  values (p_class_id, trim(p_name), trim(p_phone), lower(trim(p_email)))
  returning r.id, r.name, r.email, v_class.name, v_class.instructor,
    v_class.date, v_class.start_time, v_class.end_time;
end;
$$;

-- Preserve the return type and signature for clients using the original RPC.
create or replace function public.reserve_class(
  p_class_id uuid, p_name text, p_phone text, p_email text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.reserve_class_with_confirmation(p_class_id, p_name, p_phone, p_email);
end;
$$;

revoke execute on function public.reserve_class_with_confirmation(uuid, text, text, text) from public;
grant execute on function public.reserve_class_with_confirmation(uuid, text, text, text) to anon, authenticated;

commit;
