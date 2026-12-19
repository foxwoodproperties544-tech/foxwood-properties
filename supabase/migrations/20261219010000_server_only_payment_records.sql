-- Payment records are written by the website's server (service_role) only.
alter table public.mpesa_transactions add column if not exists metadata jsonb;

drop policy if exists "Users insert own mpesa txns" on public.mpesa_transactions;
drop policy if exists "ppp_owner_insert" on public.property_package_purchases;
drop policy if exists "Owners create their blog purchases" on public.blog_post_purchases;
drop policy if exists "ad_campaigns owner insert" on public.ad_campaigns;

revoke insert, update, delete on public.mpesa_transactions from anon, authenticated;
revoke insert, delete on public.property_package_purchases, public.blog_post_purchases from anon, authenticated;
revoke update on public.property_package_purchases, public.blog_post_purchases from anon;
revoke insert on public.ad_campaigns from anon, authenticated;
grant all on public.mpesa_transactions, public.property_package_purchases, public.blog_post_purchases, public.ad_campaigns to service_role;

-- Background jobs: server only.
revoke execute on function public.expire_offers() from public, anon, authenticated;
revoke execute on function public.send_listing_freshness_reminders() from public, anon, authenticated;
grant execute on function public.expire_offers(), public.send_listing_freshness_reminders() to service_role;
