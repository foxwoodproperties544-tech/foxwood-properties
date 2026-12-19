-- Daily totals of presses on directory companies' phone, email and website links.
-- Totals only: nothing about the person who pressed is stored.
create table public.company_clicks (
  day date not null,
  company text not null check (char_length(company) between 1 and 120),
  action text not null check (action in ('call', 'email', 'website')),
  clicks integer not null default 0 check (clicks >= 0),
  primary key (day, company, action)
);
alter table public.company_clicks enable row level security;
revoke all on public.company_clicks from public, anon, authenticated;
grant select on public.company_clicks to authenticated;
create policy "Admins read company clicks" on public.company_clicks
  for select to authenticated using (public.has_role(auth.uid(), 'admin'::public.app_role));

-- The only way to add a press. Admin presses are ignored, and the number of
-- rows per day is capped so made-up company names cannot fill the table.
create function public.track_company_click(_company text, _action text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_day date := (now() at time zone 'Africa/Nairobi')::date;
begin
  if _company is null or char_length(_company) not between 1 and 120
     or _action is null or _action not in ('call', 'email', 'website') then
    return;
  end if;
  if auth.uid() is not null and public.has_role(auth.uid(), 'admin'::public.app_role) then
    return;
  end if;
  update public.company_clicks set clicks = clicks + 1
    where day = v_day and company = _company and action = _action;
  if found then return; end if;
  if (select count(*) from public.company_clicks where day = v_day) >= 1000 then return; end if;
  insert into public.company_clicks as c (day, company, action, clicks) values (v_day, _company, _action, 1)
    on conflict (day, company, action) do update set clicks = c.clicks + 1;
end $$;
revoke all on function public.track_company_click(text, text) from public;
grant execute on function public.track_company_click(text, text) to anon, authenticated;
