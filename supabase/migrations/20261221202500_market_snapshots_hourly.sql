-- Market reports follow new listings and price changes within the hour instead of once a day.
select cron.unschedule('market-snapshots-daily') where exists (select 1 from cron.job where jobname = 'market-snapshots-daily');
select cron.unschedule('market-snapshots-hourly') where exists (select 1 from cron.job where jobname = 'market-snapshots-hourly');
select cron.schedule('market-snapshots-hourly', '20 * * * *', 'select public.refresh_market_snapshots();');
select public.refresh_market_snapshots();
