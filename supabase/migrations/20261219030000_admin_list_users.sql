-- Read-only account list for signed-in admins.
create or replace function public.admin_list_users()
returns table (
  id uuid, full_name text, email text, phone text, company_name text, verified boolean, tier text,
  created_at timestamptz, email_confirmed_at timestamptz, last_sign_in_at timestamptz, roles text[], listings bigint
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not public.has_role(auth.uid(), 'admin'::public.app_role) then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  return query
  select u.id, p.full_name::text, u.email::text, p.phone::text, p.company_name::text, coalesce(p.verified, false), p.tier::text,
    u.created_at, u.email_confirmed_at, u.last_sign_in_at,
    coalesce((select array_agg(r.role::text order by r.role::text) from public.user_roles r where r.user_id = u.id), '{}'::text[]),
    (select count(*) from public.properties x where x.owner_id = u.id)
  from auth.users u left join public.profiles p on p.id = u.id
  order by u.created_at desc
  limit 1000;
end $$;
revoke all on function public.admin_list_users() from public, anon;
grant execute on function public.admin_list_users() to authenticated;
