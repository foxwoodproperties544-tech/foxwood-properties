-- The badge expiry wrote the status 'expired', which the table refuses, so it could never have worked.
create or replace function public.expire_verification_subscriptions() returns integer
language plpgsql security definer set search_path to 'public' as $function$
declare n int;
begin
  with lapsed as (
    update public.profiles
       set verified = false,
           agent_verification_status = 'none',
           last_verif_reminder_days = null
     where verification_sub_expires_at is not null
       and verification_sub_expires_at < now() - interval '3 days'
       and verified = true
     returning id
  )
  select count(*) into n from lapsed;
  return n;
end;
$function$;

-- These four jobs existed but nothing ever started them. Times are UTC (05:00 is 8 am in Nairobi).
select cron.schedule('plan-renewal-reminders', '0 5 * * *', $$select public.send_subscription_reminders();$$);
select cron.schedule('verified-badge-reminders', '5 5 * * *', $$select public.send_verification_sub_reminders();$$);
select cron.schedule('expire-verified-badges', '10 5 * * *', $$select public.expire_verification_subscriptions();$$);
select cron.schedule('expire-offers', '35 * * * *', $$select public.expire_offers();$$);
