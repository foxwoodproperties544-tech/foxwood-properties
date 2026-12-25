-- These four jobs existed but nothing ever started them. Times are UTC (05:00 is 8 am in Nairobi).
select cron.schedule('plan-renewal-reminders', '0 5 * * *', $$select public.send_subscription_reminders();$$);
select cron.schedule('verified-badge-reminders', '5 5 * * *', $$select public.send_verification_sub_reminders();$$);
select cron.schedule('expire-verified-badges', '10 5 * * *', $$select public.expire_verification_subscriptions();$$);
select cron.schedule('expire-offers', '35 * * * *', $$select public.expire_offers();$$);
