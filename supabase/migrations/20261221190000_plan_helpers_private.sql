-- These helpers read another person's plan dates; only the database itself needs them.
revoke execute on function public.monthly_plan_until(uuid) from public, anon, authenticated;
revoke execute on function public.monthly_period_start(uuid) from public, anon, authenticated;
revoke execute on function public.monthly_used(uuid) from public, anon, authenticated;
revoke execute on function public.company_page_follows_plan() from public, anon, authenticated;
revoke execute on function public.start_listing(uuid) from public, anon;
revoke execute on function public.my_listing_allowance() from public, anon;
grant execute on function public.start_listing(uuid) to authenticated;
grant execute on function public.my_listing_allowance() to authenticated;
