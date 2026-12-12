-- Golf simulator bookings, built on top of the existing classes/reservations
-- tables. A golf slot is a `classes` row with kind = 'golf' (capacity <= 4,
-- 2 h for 9 holes or 4 h for 18 holes). Gym screens and stats filter on
-- kind = 'gym', so the two never mix.
--
-- RUN THIS IN THE SUPABASE SQL EDITOR *BEFORE* DEPLOYING THE APP CHANGES:
-- the new app code selects/filters on classes.kind.

-- 1. Slot type + golf rules ------------------------------------------------
alter table public.classes
  add column if not exists kind text not null default 'gym';

alter table public.classes drop constraint if exists classes_kind_check;
alter table public.classes
  add constraint classes_kind_check check (kind in ('gym', 'golf'));

alter table public.classes drop constraint if exists classes_golf_rules_check;
alter table public.classes
  add constraint classes_golf_rules_check check (
    kind <> 'golf'
    or (
      capacity <= 4
      and (end_time - start_time) in (interval '2 hours', interval '4 hours')
    )
  );

create index if not exists classes_kind_date_idx
  on public.classes (kind, date, start_time);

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

-- 3. reserve_class: compare against the centre's local time -----------------
-- classes.date/start_time are local wall-clock values. now() is UTC on
-- Supabase, so the old check treated an evening class as "past" hours early.
-- Everything else is unchanged from 0006.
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
