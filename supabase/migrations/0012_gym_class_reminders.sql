begin;

alter table public.reservations
  add column if not exists reminder_state text not null default 'pending'
    check (reminder_state in ('pending', 'processing', 'sent', 'failed')),
  add column if not exists reminder_sent_at timestamptz,
  add column if not exists reminder_attempts integer not null default 0
    check (reminder_attempts >= 0),
  add column if not exists reminder_error text,
  add column if not exists reminder_message_id text;

create index if not exists reservations_gym_reminder_pending_idx
  on public.reservations (class_id, id)
  where status = 'confirmed' and reminder_state = 'pending';

-- Preserve the administrator's RPC if this project already has it.
do $install$
begin
  if to_regprocedure('public.claim_gym_reminder(text,uuid)') is null then
    execute $definition$
      create function public.claim_gym_reminder(p_active_status text, p_test_id uuid default null)
      returns table (
        id uuid, class_id uuid, name text, email text, class_name text, instructor text,
        class_date date, class_start_time time, start_at timestamptz, reminder_attempts integer
      )
      language sql
      security invoker
      set search_path = ''
      as $claim$
        with candidate as (
          select r.id, c.name as class_name, c.instructor, c.date as class_date,
            c.start_time as class_start_time, timing.start_at
          from public.reservations r
          join public.classes c on c.id = r.class_id
          cross join lateral (
            select (c.date + c.start_time) at time zone 'America/Edmonton' as start_at
          ) timing
          where p_active_status = 'confirmed'
            and r.status = 'confirmed'
            and r.reminder_state = 'pending'
            and c.kind = 'gym'
            and btrim(r.email) ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
            and timing.start_at > statement_timestamp()
            and (
              (p_test_id is not null and r.id = p_test_id)
              or (
                p_test_id is null
                and timing.start_at <= statement_timestamp() + interval '2 hours'
                and r.created_at <= timing.start_at - interval '2 hours'
              )
            )
          order by timing.start_at, r.id
          limit 1
          for update of r skip locked
        )
        update public.reservations r
        set reminder_state = 'processing', reminder_attempts = r.reminder_attempts + 1
        from candidate
        where r.id = candidate.id
        returning r.id, r.class_id, r.name, r.email, candidate.class_name, candidate.instructor,
          candidate.class_date, candidate.class_start_time, candidate.start_at, r.reminder_attempts;
      $claim$;
    $definition$;
  end if;
end $install$;

revoke execute on function public.claim_gym_reminder(text, uuid) from public, anon, authenticated;
grant execute on function public.claim_gym_reminder(text, uuid) to service_role;

commit;
