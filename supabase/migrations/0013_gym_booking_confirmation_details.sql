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
