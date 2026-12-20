-- A wide property type finds its narrower ones. Keep the same as src/lib/type-groups.ts.
create or replace function public.type_matches(_wanted text, _actual text)
returns boolean language sql immutable set search_path to '' as $fn$
  select lower(_wanted) = lower(_actual) or _actual = any (case lower(_wanted)
    when 'houses' then array['Villas','Townhouses','Maisonettes','Bungalows','Duplexes']
    when 'apartments' then array['Flats','Studio Apartments','Bedsitters','Penthouses','Duplexes']
    when 'land / plots' then array['Residential Plots','Commercial Plots','Agricultural Land','Industrial Land','Mixed-Use Land','Beach Plots','Investment Land','Ranches','Farms']
    when 'commercial' then array['Commercial Buildings','Commercial Plots','Office Spaces','Shops','Retail Spaces','Warehouses','Godowns','Industrial Properties','Business Premises','Restaurants','Petrol Stations']
    when 'shops' then array['Retail Spaces']
    when 'warehouses' then array['Godowns']
    when 'farms' then array['Agricultural Land','Ranches']
    else array[]::text[] end);
$fn$;
do $do$
declare d text := pg_get_functiondef('public.run_saved_search_alerts()'::regprocedure); a text := 'lower(property_type) = lower(f->>''type'')';
begin
  if position(a in d) = 0 then raise exception 'text not found'; end if;
  execute replace(d, a, 'public.type_matches(f->>''type'', property_type)');
end $do$;

-- Visitor counter. Only daily totals: no cookies, no names, no addresses, nothing about the person.
create table public.site_visits (
  day date not null, kind text not null check (kind in ('visit', 'page', 'source')), key text not null check (char_length(key) between 1 and 160),
  total integer not null default 0 check (total >= 0), primary key (day, kind, key)
);
alter table public.site_visits enable row level security;
revoke all on public.site_visits from public, anon, authenticated;
grant select on public.site_visits to authenticated;
create policy "admins read visits" on public.site_visits for select to authenticated using (public.has_role(auth.uid(), 'admin'));

create or replace function public.track_visit(_path text, _source text default null)
returns void language plpgsql security definer set search_path to 'public' as $fn$
declare v_day date := (now() at time zone 'Africa/Nairobi')::date; v_path text := lower(left(coalesce(_path, ''), 160)); r record;
begin
  if v_path !~ '^/[a-z0-9/_.-]*$' or v_path ~ '^/(admin|dashboard|auth|dev)(/|$)' then return; end if;
  if auth.uid() is not null and public.has_role(auth.uid(), 'admin') then return; end if;
  -- _source is sent only with the first page of a visit.
  for r in select * from (values ('page', v_path), ('visit', case when _source is not null then 'all' end),
                                 ('source', case when _source ~ '^[A-Za-z0-9 .-]{1,60}$' then _source end)) x(kind, key) where key is not null loop
    update public.site_visits set total = total + 1 where day = v_day and kind = r.kind and key = r.key;
    continue when found;
    continue when r.kind <> 'visit' and (select count(*) from public.site_visits where day = v_day and kind = r.kind) >= case r.kind when 'page' then 1500 else 200 end;
    insert into public.site_visits as s (day, kind, key, total) values (v_day, r.kind, r.key, 1) on conflict (day, kind, key) do update set total = s.total + 1;
  end loop;
end $fn$;
revoke all on function public.track_visit(text, text) from public;
grant execute on function public.track_visit(text, text) to anon, authenticated;
