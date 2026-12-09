-- Run after migrating the fixture at schema 0007 to schema 0008.
do $$
declare
  v_id uuid;
  v_day date;
  v_open timestamptz;
begin
  if not exists (select 1 from public.members where id = '01000000-0000-0000-0000-000000000001')
     or not exists (select 1 from public.attendance where member_id = '01000000-0000-0000-0000-000000000001')
     or not exists (select 1 from public.consents where member_id = '01000000-0000-0000-0000-000000000001')
     or not exists (select 1 from public.classes where id = '02000000-0000-0000-0000-000000000001')
     or not exists (select 1 from public.reservations where id = '03000000-0000-0000-0000-000000000001')
  then raise exception 'Gym records lost during migration'; end if;
  if exists (select 1 from public.classes where kind <> 'gym')
     or exists (select 1 from public.reservations where id in (
       '03000000-0000-0000-0000-000000000002', '03000000-0000-0000-0000-000000000003'))
  then raise exception 'Golf records remain in the live Gym tables'; end if;
  if (select count(*) from golf_private.legacy_classes
      where id = '02000000-0000-0000-0000-000000000002' and blocks_booking
        and upper(occupied_during) - lower(occupied_during) = interval '2 hours') <> 1
  then raise exception 'Legacy slot or original duration lost'; end if;
  if (select count(*) from golf_private.legacy_reservations
      where class_id = '02000000-0000-0000-0000-000000000002'
      and (original ->> 'status', original ->> 'email') in (
        ('confirmed', 'golf@example.test'), ('cancelled', 'other-golf@example.test'))) <> 2
  then raise exception 'Legacy reservation snapshots were not preserved'; end if;
  select id into strict v_id from public.resources where name = 'Bay 1 (Main)';
  select (original ->> 'date')::date, lower(occupied_during) into strict v_day, v_open
  from golf_private.legacy_classes where id = '02000000-0000-0000-0000-000000000002';
  if not exists (select 1 from public.golf_availability(v_day, v_id, 9, 1)
    where start_at = v_open and state = 'reserved')
  then raise exception 'Previously confirmed interval could be sold again'; end if;
  perform public.reserve_class('02000000-0000-0000-0000-000000000001',
    'Another Gym Guest', '7805550104', 'new-gym@example.test');
end $$;
