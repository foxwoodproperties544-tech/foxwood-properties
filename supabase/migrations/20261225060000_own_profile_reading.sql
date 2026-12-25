-- Private profile columns are hidden from signed-in people, because other people's profiles are readable.
-- But the site also used that same door to read a person's OWN profile, so it was refused.
-- This gives each person their own full row and nobody else's.
create or replace function public.my_profile() returns setof public.profiles
language sql stable security definer set search_path = public as $$
  select * from public.profiles where id = auth.uid();
$$;
revoke all on function public.my_profile() from public, anon;
grant execute on function public.my_profile() to authenticated, service_role;

-- People who joined with my referral code: name and date only.
create or replace function public.my_referrals() returns table (id uuid, full_name text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, p.created_at from public.profiles p
  where p.referred_by = auth.uid() order by p.created_at desc;
$$;
revoke all on function public.my_referrals() from public, anon;
grant execute on function public.my_referrals() to authenticated, service_role;

-- The Verified badge is public, but the column was never opened, so every read of company pages failed.
grant select (verified) on public.company_pages to anon, authenticated;
