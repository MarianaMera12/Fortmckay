-- Run as the schema owner in a disposable database after applying 0012.
begin;

do $$
declare
  v_due uuid;
  v_future uuid;
  v_past uuid;
  v_test_id uuid := gen_random_uuid();
  v_early_id uuid := gen_random_uuid();
  v_past_id uuid := gen_random_uuid();
  v_cancelled_id uuid := gen_random_uuid();
  v_start timestamptz := statement_timestamp() + interval '1 hour';
  v_local timestamp;
  v_claim record;
  v_seen integer := 0;
begin
  if has_function_privilege('anon', 'public.claim_gym_reminder(text,uuid)', 'EXECUTE')
    or has_function_privilege('authenticated', 'public.claim_gym_reminder(text,uuid)', 'EXECUTE')
    or not has_function_privilege('service_role', 'public.claim_gym_reminder(text,uuid)', 'EXECUTE') then
    raise exception 'Unexpected claim RPC permissions';
  end if;

  v_local := v_start at time zone 'America/Edmonton';
  insert into public.classes (name, instructor, date, start_time, end_time, capacity)
  values ('Due class', 'Test', v_local::date, v_local::time, time '24:00', 30)
  returning id into v_due;
  v_local := (v_start + interval '3 hours') at time zone 'America/Edmonton';
  insert into public.classes (name, instructor, date, start_time, end_time, capacity)
  values ('Future class', 'Test', v_local::date, v_local::time, time '24:00', 30)
  returning id into v_future;
  v_local := (v_start - interval '3 hours') at time zone 'America/Edmonton';
  insert into public.classes (name, instructor, date, start_time, end_time, capacity)
  values ('Past class', 'Test', v_local::date, v_local::time, time '24:00', 30)
  returning id into v_past;

  insert into public.reservations (id, class_id, name, phone, email, status, created_at) values
    (v_test_id, v_future, 'Test', '5551234567', 'test@example.test', 'confirmed', now() - interval '3 hours'),
    (v_early_id, v_due, 'Late booking', '5551234567', 'late@example.test', 'confirmed', now()),
    (v_past_id, v_past, 'Past', '5551234567', 'past@example.test', 'confirmed', now() - interval '5 hours'),
    (v_cancelled_id, v_due, 'Cancelled', '5551234567', 'cancelled@example.test', 'cancelled', now() - interval '3 hours');
  insert into public.reservations (class_id, name, phone, email, created_at)
  select v_due, 'Participant', '5551234567', 'participant-' || n || '@example.test', now() - interval '3 hours'
  from generate_series(1, 20) n;

  execute 'set local role service_role';
  loop
    select * into v_claim from public.claim_gym_reminder('confirmed', null);
    exit when not found;
    if v_claim.class_id is distinct from v_due or v_claim.start_at is distinct from v_start
      or v_claim.id = v_early_id or v_claim.id = v_cancelled_id or v_claim.reminder_attempts <> 1 then
      raise exception 'Live claim returned an ineligible reservation or incorrect class details';
    end if;
    v_seen := v_seen + 1;
    if v_seen > 20 then raise exception 'Live claim returned a duplicate'; end if;
  end loop;
  if v_seen <> 20 then raise exception 'Expected 20 eligible participants'; end if;

  if exists (select 1 from public.claim_gym_reminder('confirmed', v_past_id))
    or exists (select 1 from public.claim_gym_reminder('confirmed', v_cancelled_id)) then
    raise exception 'Test mode ignored class time or reservation status';
  end if;
  select * into strict v_claim from public.claim_gym_reminder('confirmed', v_test_id);
  if v_claim.id <> v_test_id or v_claim.reminder_attempts <> 1
    or exists (select 1 from public.claim_gym_reminder('confirmed', v_test_id)) then
    raise exception 'Test mode scope or duplicate prevention failed';
  end if;
  execute 'reset role';

  if timestamp '2025-01-15 18:30' at time zone 'America/Edmonton' <> timestamptz '2025-01-16 01:30Z'
    or timestamp '2025-07-15 18:30' at time zone 'America/Edmonton' <> timestamptz '2025-07-16 00:30Z' then
    raise exception 'Unexpected winter or summer timezone conversion';
  end if;
end $$;

rollback;
