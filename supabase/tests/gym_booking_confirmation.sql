-- Run as the schema owner in a disposable database after applying 0013.
begin;

do $$
declare
  v_class uuid;
  v_legacy_class uuid;
  v_past_class uuid;
  v_booking record;
  v_day date := (now() at time zone 'America/Edmonton')::date + 1;
begin
  insert into public.classes (name, instructor, date, start_time, end_time, capacity)
  values ('Mobility', 'Alex', v_day, '18:30', '19:15', 1) returning id into v_class;
  insert into public.classes (name, instructor, date, start_time, end_time, capacity)
  values ('Strength', '', v_day, '09:00', '10:00', 1) returning id into v_legacy_class;
  insert into public.classes (name, instructor, date, start_time, end_time, capacity)
  values ('Past class', '', v_day - 2, '09:00', '10:00', 1) returning id into v_past_class;

  execute 'set local role anon';
  select * into strict v_booking from public.reserve_class_with_confirmation(
    v_class, ' Jamie Doe ', ' 5551234567 ', ' JAMIE@EXAMPLE.TEST ');
  if (v_booking.name, v_booking.email, v_booking.class_name, v_booking.instructor,
      v_booking.class_date, v_booking.class_start_time, v_booking.class_end_time)
    is distinct from ('Jamie Doe'::text, 'jamie@example.test'::text, 'Mobility'::text,
      'Alex'::text, v_day, time '18:30', time '19:15') then
    raise exception 'RPC did not return the stored contact and official class details';
  end if;

  begin
    perform public.reserve_class(v_class, 'Duplicate', '5551234567', ' JAMIE@example.test ');
    raise exception 'Legacy RPC accepted a duplicate booked through the new RPC';
  exception when raise_exception then
    if sqlerrm <> 'ALREADY_RESERVED' then raise; end if;
  end;
  perform public.reserve_class(v_legacy_class, 'Legacy caller', '5551234567', 'legacy@example.test');
  begin
    perform public.reserve_class_with_confirmation(v_legacy_class, 'Other', '5551234567', 'other@example.test');
    raise exception 'New RPC ignored a slot booked through the legacy RPC';
  exception when raise_exception then
    if sqlerrm <> 'CLASS_FULL' then raise; end if;
  end;
  begin
    perform public.reserve_class_with_confirmation(v_past_class, 'Past', '5551234567', 'past@example.test');
    raise exception 'New RPC accepted a past class';
  exception when raise_exception then
    if sqlerrm <> 'CLASS_PAST' then raise; end if;
  end;
  begin
    if exists (select 1 from public.reservations where id = v_booking.reservation_id) then
      raise exception 'Anonymous caller could read existing reservations';
    end if;
  exception when insufficient_privilege then null;
  end;

  execute 'reset role';
  if not exists (
    select 1 from public.reservations r
    where r.id = v_booking.reservation_id and r.class_id = v_class and r.status = 'confirmed'
      and r.name = v_booking.name and r.email = v_booking.email and r.phone = '5551234567'
  ) then
    raise exception 'The returned contact did not come from the confirmed row';
  end if;
  if (select count(*) from public.reservations where class_id in (v_class, v_legacy_class, v_past_class)) <> 2 then
    raise exception 'Unexpected extra reservations';
  end if;
end $$;

rollback;
