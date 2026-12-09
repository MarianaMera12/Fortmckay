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

-- GOLF SIMULATOR (see migrations/0007_golf_simulator.sql) --------------------
-- 2. Golf slots may not overlap (one simulator) -----------------------------
create or replace function public.golf_prevent_overlap()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.kind <> 'golf' then
    return new;
  end if;

  -- serialise golf slot writes so two admins can't create overlapping slots
  perform pg_advisory_xact_lock(hashtext('golf_slots'));

  if exists (
    select 1
      from classes c
     where c.kind = 'golf'
       and c.id <> new.id
       and c.date = new.date
       and c.start_time < new.end_time
       and c.end_time > new.start_time
  ) then
    raise exception 'GOLF_OVERLAP';
  end if;

  return new;
end;
$$;

drop trigger if exists golf_prevent_overlap on public.classes;
create trigger golf_prevent_overlap
  before insert or update on public.classes
  for each row execute function public.golf_prevent_overlap();

-- 4. Public self-service for golf bookings ----------------------------------
-- The public cannot read `reservations`, so these security-definer functions
-- are the only way in. A booking is identified by the email AND phone it was
-- made with (phone compared on its last 10 digits, so "+1 (780) 555-0100" and
-- "7805550100" match). Golf only, upcoming only.

create or replace function public.my_golf_reservations(
  p_email text,
  p_phone text
) returns table (
  reservation_id uuid,
  class_id       uuid,
  slot_name      text,
  slot_date      date,
  slot_start     time,
  slot_end       time
)
language sql
stable
security definer
set search_path = public
as $$
  select r.id, c.id, c.name, c.date, c.start_time, c.end_time
    from reservations r
    join classes c on c.id = r.class_id
   where c.kind = 'golf'
     and r.status = 'confirmed'
     and (c.date + c.start_time) >= (now() at time zone 'America/Edmonton')
     and lower(trim(r.email)) = lower(trim(p_email))
     and length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) >= 7
     and right(regexp_replace(r.phone, '\D', '', 'g'), 10)
         = right(regexp_replace(p_phone, '\D', '', 'g'), 10)
   order by c.date, c.start_time;
$$;

create or replace function public.cancel_my_golf_reservation(
  p_reservation_id uuid,
  p_email          text,
  p_phone          text
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  update reservations r
     set status = 'cancelled'
    from classes c
   where r.id = p_reservation_id
     and c.id = r.class_id
     and c.kind = 'golf'
     and r.status = 'confirmed'
     and (c.date + c.start_time) >= (now() at time zone 'America/Edmonton')
     and lower(trim(r.email)) = lower(trim(p_email))
     and length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) >= 7
     and right(regexp_replace(r.phone, '\D', '', 'g'), 10)
         = right(regexp_replace(p_phone, '\D', '', 'g'), 10);

  get diagnostics v_count = row_count;
  if v_count = 0 then
    raise exception 'RESERVATION_NOT_FOUND';
  end if;
end;
$$;

-- Moves a booking to another golf slot atomically: the target slot is locked,
-- capacity / past / duplicate checks run, then the same reservation row is
-- re-pointed, so the person never ends up with zero or two bookings.
create or replace function public.move_my_golf_reservation(
  p_reservation_id uuid,
  p_email          text,
  p_phone          text,
  p_new_class_id   uuid
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old_class uuid;
  v_kind      text;
  v_capacity  int;
  v_date      date;
  v_start     time;
  v_taken     int;
begin
  select r.class_id into v_old_class
    from reservations r
    join classes c on c.id = r.class_id
   where r.id = p_reservation_id
     and c.kind = 'golf'
     and r.status = 'confirmed'
     and (c.date + c.start_time) >= (now() at time zone 'America/Edmonton')
     and lower(trim(r.email)) = lower(trim(p_email))
     and length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) >= 7
     and right(regexp_replace(r.phone, '\D', '', 'g'), 10)
         = right(regexp_replace(p_phone, '\D', '', 'g'), 10);

  if v_old_class is null then
    raise exception 'RESERVATION_NOT_FOUND';
  end if;

  if v_old_class = p_new_class_id then
    raise exception 'SAME_SLOT';
  end if;

  select kind, capacity, date, start_time
    into v_kind, v_capacity, v_date, v_start
    from classes where id = p_new_class_id for update;

  if v_kind is distinct from 'golf' then
    raise exception 'CLASS_NOT_FOUND';
  end if;

  if (v_date + v_start) < (now() at time zone 'America/Edmonton') then
    raise exception 'CLASS_PAST';
  end if;

  if exists (
    select 1 from reservations
     where class_id = p_new_class_id
       and status = 'confirmed'
       and lower(trim(email)) = lower(trim(p_email))
  ) then
    raise exception 'ALREADY_RESERVED';
  end if;

  select count(*) into v_taken
    from reservations
   where class_id = p_new_class_id and status = 'confirmed';

  if v_taken >= v_capacity then
    raise exception 'CLASS_FULL';
  end if;

  update reservations set class_id = p_new_class_id where id = p_reservation_id;
end;
$$;

revoke all on function public.my_golf_reservations(text, text) from public;
revoke all on function public.cancel_my_golf_reservation(uuid, text, text) from public;
revoke all on function public.move_my_golf_reservation(uuid, text, text, uuid) from public;
grant execute on function public.my_golf_reservations(text, text) to anon, authenticated;
grant execute on function public.cancel_my_golf_reservation(uuid, text, text) to anon, authenticated;
grant execute on function public.move_my_golf_reservation(uuid, text, text, uuid) to anon, authenticated;

-- 5. Admin: move a booking to another golf slot -----------------------------
-- Same atomic checks as above, but for signed-in staff (no email/phone needed).
create or replace function public.admin_move_golf_reservation(
  p_reservation_id uuid,
  p_new_class_id   uuid
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old_class uuid;
  v_email     text;
  v_kind      text;
  v_capacity  int;
  v_date      date;
  v_start     time;
  v_taken     int;
begin
  if auth.role() <> 'authenticated' then
    raise exception 'NOT_AUTHORIZED';
  end if;

  select r.class_id, r.email into v_old_class, v_email
    from reservations r
    join classes c on c.id = r.class_id
   where r.id = p_reservation_id
     and c.kind = 'golf'
     and r.status = 'confirmed';

  if v_old_class is null then
    raise exception 'RESERVATION_NOT_FOUND';
  end if;

  if v_old_class = p_new_class_id then
    raise exception 'SAME_SLOT';
  end if;

  select kind, capacity, date, start_time
    into v_kind, v_capacity, v_date, v_start
    from classes where id = p_new_class_id for update;

  if v_kind is distinct from 'golf' then
    raise exception 'CLASS_NOT_FOUND';
  end if;

  if (v_date + v_start) < (now() at time zone 'America/Edmonton') then
    raise exception 'CLASS_PAST';
  end if;

  if exists (
    select 1 from reservations
     where class_id = p_new_class_id
       and status = 'confirmed'
       and lower(trim(email)) = lower(trim(v_email))
  ) then
    raise exception 'ALREADY_RESERVED';
  end if;

  select count(*) into v_taken
    from reservations
   where class_id = p_new_class_id and status = 'confirmed';

  if v_taken >= v_capacity then
    raise exception 'CLASS_FULL';
  end if;

  update reservations set class_id = p_new_class_id where id = p_reservation_id;
end;
$$;

revoke all on function public.admin_move_golf_reservation(uuid, uuid) from public, anon;
grant execute on function public.admin_move_golf_reservation(uuid, uuid) to authenticated;
