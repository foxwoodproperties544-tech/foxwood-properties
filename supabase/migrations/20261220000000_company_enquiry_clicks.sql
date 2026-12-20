-- Also count enquiries sent from a company's page.
alter table public.company_clicks drop constraint company_clicks_action_check;
alter table public.company_clicks add constraint company_clicks_action_check
  check (action in ('call', 'email', 'website', 'enquiry'));
create or replace function public.track_company_click(_company text, _action text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_day date := (now() at time zone 'Africa/Nairobi')::date;
begin
  if _company is null or char_length(_company) not between 1 and 120
     or _action is null or _action not in ('call', 'email', 'website', 'enquiry') then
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
