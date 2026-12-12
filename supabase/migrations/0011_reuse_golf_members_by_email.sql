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
