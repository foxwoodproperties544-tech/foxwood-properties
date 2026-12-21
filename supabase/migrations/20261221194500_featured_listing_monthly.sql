-- Paid featuring ends on its date (admin featuring has no date and stays); owners get a reminder 3 days before.
create or replace function public.expire_featured_listings()
returns integer language plpgsql security definer set search_path to 'public' as $$
declare n integer;
begin
  insert into public.notifications (user_id, type, title, body, link)
  select p.owner_id, 'featured_expiring', 'Featured listing ends soon',
         'Your listing "' || p.title || '" stops being featured on ' || to_char(p.featured_until at time zone 'Africa/Nairobi', 'DD Mon') || '. Pay KSh 500 to keep it at the top for another month.',
         '/dashboard/feature/' || p.id
    from public.properties p
   where p.is_featured and p.featured_until between now() and now() + interval '3 days'
     and not exists (select 1 from public.notifications x where x.user_id = p.owner_id and x.type = 'featured_expiring'
                      and x.link = '/dashboard/feature/' || p.id and x.created_at > now() - interval '5 days');
  with ended as (
    update public.properties set is_featured = false, featured = false, featured_until = null
     where featured_until is not null and featured_until < now() and (is_featured or featured)
       and not exists (select 1 from public.property_package_purchases pp join public.listing_packages lp on lp.id = pp.package_id
                        where pp.property_id = properties.id and pp.status = 'active' and lp.is_featured and (pp.expires_at is null or pp.expires_at > now()))
    returning id
  ) select count(*) into n from ended;
  return n;
end $$;
revoke execute on function public.expire_featured_listings() from public, anon, authenticated;
select cron.unschedule('expire-featured-listings') where exists (select 1 from cron.job where jobname = 'expire-featured-listings');
select cron.schedule('expire-featured-listings', '25 * * * *', 'select public.expire_featured_listings();');
