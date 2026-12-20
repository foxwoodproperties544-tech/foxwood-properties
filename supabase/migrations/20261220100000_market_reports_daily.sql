-- Market reports: add nationwide-by-category figures, drop stale rows, merge town spellings,
-- count days on market only up to today, and refresh every day.
CREATE OR REPLACE FUNCTION public.refresh_market_snapshots()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE n integer := 0;
BEGIN
  DELETE FROM public.market_snapshots
   WHERE period >= (date_trunc('month', now()) - interval '11 months')::date;

  WITH base AS (
    SELECT
      gs::date AS period,
      p.county,
      replace(initcap(lower(nullif(btrim(p.town), ''))), '''A', '''a') AS town,
      p.category, p.property_type, p.price, p.bedrooms,
      COALESCE(p.published_at, p.created_at) AS listed_at
    FROM generate_series(
           date_trunc('month', now()) - interval '11 months',
           date_trunc('month', now()),
           interval '1 month') gs
    JOIN public.properties p
      ON p.status = 'published'
     AND p.price > 0
     AND COALESCE(p.published_at, p.created_at) < (gs + interval '1 month')
  )
  INSERT INTO public.market_snapshots
    (period, county, town, category, property_type, listing_count, new_listings,
     median_price, avg_price, min_price, max_price, avg_price_per_bedroom, avg_days_on_market)
  SELECT
    period, county, town, category, property_type,
    count(*)::int,
    count(*) FILTER (WHERE listed_at >= period)::int,
    percentile_cont(0.5) WITHIN GROUP (ORDER BY price),
    round(avg(price)::numeric, 0),
    min(price), max(price),
    round(avg(price / NULLIF(bedrooms, 0))::numeric, 0),
    round(avg(GREATEST(0, EXTRACT(epoch FROM (LEAST(now(), period + interval '1 month') - listed_at)) / 86400))::numeric, 1)
  FROM base
  GROUP BY GROUPING SETS (
    (period),
    (period, category),
    (period, county),
    (period, county, town),
    (period, county, category),
    (period, county, town, category),
    (period, county, town, category, property_type)
  )
  -- A listing with a blank field must not produce a second row for the wider area.
  HAVING (GROUPING(county) = 1 OR county IS NOT NULL)
     AND (GROUPING(town) = 1 OR town IS NOT NULL)
     AND (GROUPING(category) = 1 OR category IS NOT NULL)
     AND (GROUPING(property_type) = 1 OR property_type IS NOT NULL);

  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END;
$function$;

REVOKE ALL ON FUNCTION public.refresh_market_snapshots() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_market_snapshots() TO service_role;

-- 00:20 in Nairobi, every day.
SELECT cron.schedule('market-snapshots-daily', '20 21 * * *', 'SELECT public.refresh_market_snapshots();');
SELECT public.refresh_market_snapshots();
