-- Golf uses the same authenticated staff sessions as the Gym admin.
create or replace function public.is_golf_admin()
returns boolean language sql stable set search_path = ''
as $$
  select auth.uid() is not null
    and coalesce(auth.jwt() ->> 'role' = 'authenticated', false)
$$;
