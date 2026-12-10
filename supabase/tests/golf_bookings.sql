-- Run as the schema owner in a disposable database after 0011.
begin;

create function pg_temp.assert_golf(condition boolean, message text)
returns void language plpgsql as $$
begin
  if condition is distinct from true then raise exception 'Assertion failed: %', message; end if;
end $$;

do $$
declare
  v_day date := golf_private.edmonton_local(now())::date + 14;
  v_winter date := date '2026-01-15';
  v_summer date := date '2026-07-15';
  v_alberta date := date '2027-01-15';
  v_open timestamptz := golf_private.edmonton_instant(v_day + time '08:00');
  v_admin uuid := 'ac000000-0000-0000-0000-000000000001';
  v_bay uuid;
  v_other uuid;
  v_inactive uuid;
  v_first uuid;
  v_full uuid;
  v_admin_booking uuid;
  v_stamp timestamptz;
  v_member uuid;
  v_count bigint;
  v_index integer;
begin
  select id into strict v_bay from public.resources where name = 'Bay 1 (Main)' and capacity = 4 and is_active;
  insert into public.resources (name, capacity) values ('Test second bay', 2) returning id into v_other;
  insert into public.resources (name, capacity, is_active) values ('Test inactive bay', 4, false) returning id into v_inactive;
  insert into auth.users (id) values (v_admin);

  execute 'set local role anon';
  perform pg_temp.assert_golf((select count(*) = 2 from public.list_golf_resources()), 'only active public bays');
  begin
    perform email from public.golf_members;
    raise exception 'Anonymous membership read succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    perform email from public.golf_reservations;
    raise exception 'Anonymous contact read succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.admin_golf_reservations_on_date(v_day);
    raise exception 'Anonymous administrative RPC succeeded';
  exception when insufficient_privilege then null;
  end;
  perform pg_temp.assert_golf((select count(*) = 8 from public.golf_availability(v_day, v_bay, 9, 1)), '1h45 turns');
  perform pg_temp.assert_golf(
    (select max(start_at) = v_open + interval '12 hours 15 minutes'
     from public.golf_availability(v_day, v_bay, 9, 1) where state = 'available'), 'last half round');
  perform pg_temp.assert_golf(
    (select max(start_at) = v_open + interval '10 hours 30 minutes'
     from public.golf_availability(v_day, v_bay, 18, 1) where state = 'available'), 'last full round');
  perform pg_temp.assert_golf(
    (select min(start_at) = (v_winter + time '15:00') at time zone 'UTC'
     from public.golf_availability(v_winter, v_bay, 9, 1)) and
    (select min(start_at) = (v_summer + time '14:00') at time zone 'UTC'
     from public.golf_availability(v_summer, v_bay, 9, 1)), 'Edmonton historical winter/summer UTC offsets');
  perform pg_temp.assert_golf(
    (select min(start_at) = (v_alberta + time '14:00') at time zone 'UTC'
     from public.golf_availability(v_alberta, v_bay, 9, 1)), 'Alberta Time is UTC-06 throughout winter');
  perform pg_temp.assert_golf(
    (select count(*) = 0 from public.golf_availability(v_day - 20, v_bay, 9, 1) where state = 'available'),
    'past times are not offered');

  v_first := public.create_golf_reservation(v_bay, v_open, 9, 4,
    ' First ', ' Guest ', '+1 (780) 555-0120', ' FIRST@example.test ');
  begin
    perform public.create_golf_reservation(v_bay, v_open, 9, 1,
      'Conflict', 'Guest', '7805550121', 'conflict@example.test');
    raise exception 'An overlapping booking succeeded';
  exception when exclusion_violation then null;
  end;
  v_full := public.create_golf_reservation(v_bay, v_open + interval '105 minutes', 18, 2,
    'Second', 'Guest', '7805550122', 'second@example.test');
  perform public.create_golf_reservation(v_other, v_open, 18, 2,
    'Other', 'Bay', '7805550123', 'other@example.test');

  for v_index in 1..8 loop
    begin
      perform public.create_golf_reservation(
        case v_index when 1 then v_other when 2 then v_inactive when 8 then gen_random_uuid() else v_bay end,
        case v_index
          when 4 then v_open + interval '13 hours'
          when 5 then v_open + interval '3 hours 5 minutes'
          when 6 then v_open - interval '20 days'
          else v_open + interval '7 hours'
        end,
        case v_index when 3 then 12 else 9 end,
        case v_index when 1 then 3 when 7 then 0 else 1 end,
        'Invalid', 'Guest', '7805550124', 'invalid@example.test');
      raise exception 'Invalid booking % succeeded', v_index;
    exception when raise_exception then
      if sqlerrm <> (array['GOLF_INVALID_PLAYERS','GOLF_RESOURCE_INACTIVE','GOLF_INVALID_HOLES',
        'GOLF_OUTSIDE_HOURS','GOLF_OUTSIDE_HOURS','GOLF_TIME_PAST','GOLF_INVALID_PLAYERS',
        'GOLF_RESOURCE_NOT_FOUND'])[v_index] then raise; end if;
    end;
  end loop;
  begin
    perform public.golf_availability(v_day, v_bay, 9, 1, v_first);
    raise exception 'Anonymous exclusion was accepted';
  exception when raise_exception then
    if sqlerrm <> 'GOLF_UNAUTHORIZED' then raise; end if;
  end;

  execute 'reset role';
  perform pg_temp.assert_golf(not exists (
    select 1 from public.golf_members where email in ('conflict@example.test','invalid@example.test')
  ), 'failed transactions leave no orphaned members');
  select golf_member_id, updated_at into strict v_member, v_stamp from public.golf_reservations where id = v_first;
  perform pg_temp.assert_golf((select email = 'first@example.test' and name = 'First Guest'
    and source = 'public' and created_by is null and end_at - start_at = interval '90 minutes'
    from public.golf_reservations where id = v_first), 'normalized and attributed half round');
  perform pg_temp.assert_golf((select end_at - start_at = interval '180 minutes'
    from public.golf_reservations where id = v_full), 'full round duration');

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', '{"role":"authenticated"}', true);
  select count(*) into v_count from public.golf_members;
  perform pg_temp.assert_golf(v_count = 0, 'a session without a user ID cannot read Golf members');
  begin
    perform public.admin_golf_reservations_on_date(v_day);
    raise exception 'An administrative RPC succeeded without a user ID';
  exception when raise_exception then
    if sqlerrm <> 'GOLF_UNAUTHORIZED' then raise; end if;
  end;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  perform pg_temp.assert_golf((select count(*) = 3 from public.golf_members),
    'the same authenticated staff session can read Golf members');
  perform pg_temp.assert_golf((select count(*) = 1 from public.admin_search_golf_members('first guest')),
    'staff can search by full name');
  perform pg_temp.assert_golf((select count(*) = 1 from public.admin_search_golf_members('7805550120')),
    'staff can find a formatted phone number');
  update public.golf_members set email = 'edited@example.test' where id = v_member;
  perform pg_temp.assert_golf((select email = 'first@example.test' from public.golf_reservations where id = v_first),
    'member edits do not change historical contact snapshots');
  v_admin_booking := public.admin_create_golf_reservation(v_bay, v_open + interval '7 hours', 9, 2, v_member);
  perform pg_temp.assert_golf((select source = 'admin' and created_by = v_admin and golf_member_id = v_member
    from public.golf_reservations where id = v_admin_booking), 'admin attribution and selected member');
  perform pg_temp.assert_golf((select state = 'available' from public.golf_availability(v_day, v_bay, 9, 4, v_first)
    where start_at = v_open), 'admin can exclude the reservation being edited');
  begin
    perform public.admin_update_golf_reservation(v_first, v_stamp, v_bay, v_open + interval '105 minutes', 9, 4);
    raise exception 'Conflicting reschedule succeeded';
  exception when exclusion_violation then null;
  end;
  perform pg_temp.assert_golf((select start_at = v_open and status = 'confirmed'
    from public.golf_reservations where id = v_first), 'failed reprogramming preserves booking');
  perform public.admin_set_golf_reservation_status(v_first, v_stamp, 'cancelled');
  perform pg_temp.assert_golf((select cancelled_at is not null from public.golf_reservations where id = v_first),
    'cancelling preserves the record and stamps time');
  perform pg_temp.assert_golf((select state = 'available' from public.golf_availability(v_day, v_bay, 9, 4)
    where start_at = v_open), 'cancelling releases the interval');
  select updated_at into strict v_stamp from public.golf_reservations where id = v_admin_booking;
  perform public.admin_update_golf_reservation(v_admin_booking, v_stamp, v_bay, v_open + interval '7 hours', 18, 2);
  perform pg_temp.assert_golf((select end_at = v_open + interval '10 hours' and updated_at > v_stamp
    from public.golf_reservations where id = v_admin_booking), 'editing holes recalculates the duration');
  begin
    perform public.admin_set_golf_reservation_status(v_admin_booking, v_stamp, 'no_show');
    raise exception 'Stale update succeeded';
  exception when raise_exception then
    if sqlerrm <> 'GOLF_BOOKING_CHANGED' then raise; end if;
  end;
  select updated_at into strict v_stamp from public.golf_reservations where id = v_admin_booking;
  begin
    perform public.admin_set_golf_reservation_status(v_admin_booking, v_stamp, 'completed');
    raise exception 'Confirmed to completed was accepted';
  exception when raise_exception then
    if sqlerrm <> 'GOLF_INVALID_TRANSITION' then raise; end if;
  end;
  perform public.admin_set_golf_reservation_status(v_admin_booking, v_stamp, 'in_progress');
  select updated_at into strict v_stamp from public.golf_reservations where id = v_admin_booking;
  perform public.admin_set_golf_reservation_status(v_admin_booking, v_stamp, 'completed');
  perform pg_temp.assert_golf((select count(*) = 4 from public.admin_golf_reservations_on_date(v_day)), 'daily list includes history');
  update public.resources set is_active = false where id = v_other;
  perform pg_temp.assert_golf(exists (select 1 from public.golf_reservations where resource_id = v_other),
    'deactivation retains existing reservations');
  execute 'reset role';

  -- Bypass the RPC only as owner to exercise the table duration and foreign-key constraints.
  begin
    insert into public.golf_reservations (
      golf_member_id, resource_id, name, phone, email, players_count, holes_count, start_at, end_at, source
    ) values (v_member, v_bay, 'Test', '7805550120', 'first@example.test', 1, 9,
      v_open + interval '10 hours 30 minutes', v_open + interval '12 hours 30 minutes', 'public');
    raise exception 'Incorrect duration succeeded';
  exception when check_violation then null;
  end;
  begin
    insert into public.golf_reservations (
      golf_member_id, resource_id, name, phone, email, players_count, holes_count, start_at, end_at, source
    ) values (gen_random_uuid(), v_bay, 'Test', '7805550120', 'first@example.test', 1, 9,
      v_open + interval '10 hours 30 minutes', v_open + interval '12 hours', 'public');
    raise exception 'Missing member accepted';
  exception when foreign_key_violation then null;
  end;

  execute 'set local role anon';
  perform public.create_golf_reservation(v_bay, v_open + interval '1 day', 9, 1,
    'Quota', 'Guest', '7805550125', 'quota@example.test');
  for v_index in 1..5 loop
    perform public.create_golf_reservation(v_bay, v_open + make_interval(days => v_index + 1), 9, 1,
      'Returning', 'Guest', '7805550126', ' QUOTA@EXAMPLE.TEST ');
  end loop;
  begin
    perform public.create_golf_reservation(v_bay, v_open + interval '7 days', 9, 1,
      'Quota', 'Guest', '7805550127', 'quota@example.test');
    raise exception 'Public contact rate limit was not enforced';
  exception when raise_exception then
    if sqlerrm <> 'GOLF_RATE_LIMIT' then raise; end if;
  end;
  execute 'reset role';
  select id into strict v_member from public.golf_members where email = 'quota@example.test';
  perform pg_temp.assert_golf((select first_name = 'Quota' and phone = '7805550125'
    from public.golf_members where id = v_member), 'repeat bookings preserve the member profile');
  perform pg_temp.assert_golf((select count(*) = 6 and bool_and(golf_member_id = v_member)
    from public.golf_reservations where email = 'quota@example.test'), 'repeat bookings reuse the normalized email member');
  perform pg_temp.assert_golf((select count(*) = 5
    from public.golf_reservations where golf_member_id = v_member
      and name = 'Returning Guest' and phone = '7805550126'), 'repeat bookings save the contact entered for that reservation');

  insert into public.golf_members (first_name, last_name, phone, email, created_at)
  values ('Original', 'Guest', '7805550128', 'legacy-duplicate@example.test', now() - interval '2 days')
  returning id into v_member;
  insert into public.golf_members (first_name, last_name, phone, email, created_at)
  values ('Second', 'Guest', '7805550128', 'legacy-duplicate@example.test', now() - interval '1 day');
  execute 'set local role anon';
  v_first := public.create_golf_reservation(v_bay, v_open + interval '8 days', 9, 1,
    'Returning', 'Guest', '7805550128', 'legacy-duplicate@example.test');
  execute 'reset role';
  perform pg_temp.assert_golf((select golf_member_id = v_member from public.golf_reservations where id = v_first),
    'pre-existing duplicate emails reuse the oldest member');
  perform pg_temp.assert_golf((select count(*) = 2 from public.golf_members where email = 'legacy-duplicate@example.test'),
    'historical duplicates are preserved');
end $$;

rollback;
