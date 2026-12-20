-- 1. Count visits to a company's page.
alter table public.company_clicks drop constraint company_clicks_action_check;
alter table public.company_clicks add constraint company_clicks_action_check check (action = any (array['view','call','email','website','enquiry']));

create or replace function public.track_company_click(_company text, _action text)
returns void language plpgsql security definer set search_path to '' as $fn$
declare v_day date := (now() at time zone 'Africa/Nairobi')::date;
begin
  if _company is null or char_length(_company) not between 1 and 120
     or _action is null or _action not in ('view', 'call', 'email', 'website', 'enquiry') then return; end if;
  -- Staff and the company itself are not visitors.
  if auth.uid() is not null and (public.has_role(auth.uid(), 'admin'::public.app_role)
     or exists (select 1 from public.company_pages p where p.company = _company and p.owner_id = auth.uid())) then return; end if;
  update public.company_clicks set clicks = clicks + 1 where day = v_day and company = _company and action = _action;
  if found then return; end if;
  if (select count(*) from public.company_clicks where day = v_day) >= 1000 then return; end if;
  insert into public.company_clicks as c (day, company, action, clicks) values (v_day, _company, _action, 1)
    on conflict (day, company, action) do update set clicks = c.clicks + 1;
end $fn$;

-- 2. Paid positions in the directory.
create table public.company_positions (
  id uuid primary key default gen_random_uuid(),
  slug text not null references public.company_pages (slug) on delete cascade,
  kind text not null check (kind in ('featured', 'top1', 'top2', 'top3')),
  user_id uuid,
  amount numeric not null check (amount > 0),
  reference text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  last_reminder text,
  created_at timestamptz not null default now()
);
create index company_positions_kind_idx on public.company_positions (kind, ends_at);
alter table public.company_positions enable row level security;
revoke all on public.company_positions from public, anon, authenticated;
grant select on public.company_positions to authenticated;
create policy "own positions or admin" on public.company_positions for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

-- What visitors need to see: who holds which position now. No dates, no amounts.
create or replace function public.company_positions_now()
returns table (slug text, kind text) language sql stable security definer set search_path to 'public' as $fn$
  select distinct p.slug, p.kind from public.company_positions p where now() >= p.starts_at and now() < p.ends_at;
$fn$;
revoke all on function public.company_positions_now() from public;
grant execute on function public.company_positions_now() to anon, authenticated;

-- What a company may buy. Positions 1 to 3 have one holder each.
create or replace function public.company_position_offers(_slug text)
returns table (kind text, mine_until timestamptz, taken_until timestamptz, held boolean)
language plpgsql stable security definer set search_path to 'public' as $fn$
begin
  if not exists (select 1 from public.company_pages where company_pages.slug = _slug and owner_id = auth.uid()) then
    raise exception 'You do not manage this company.';
  end if;
  return query select k.kind,
      (select max(p.ends_at) from public.company_positions p where p.kind = k.kind and p.slug = _slug and p.ends_at > now()),
      case when k.kind <> 'featured' then (select max(p.ends_at) from public.company_positions p where p.kind = k.kind and p.slug <> _slug and p.ends_at > now()) end,
      k.kind <> 'featured' and exists (select 1 from public.mpesa_transactions t where t.status = 'pending' and t.claimed_code is not null
        and t.tier = 'company_' || k.kind and t.metadata->>'slug' <> _slug)
    from (values ('top1'), ('top2'), ('top3'), ('featured')) k(kind);
end $fn$;
revoke all on function public.company_position_offers(text) from public, anon;
grant execute on function public.company_position_offers(text) to authenticated;

-- Adds one paid month. If another company still holds the position, the month starts when theirs ends, so nobody loses money.
create or replace function public.apply_company_position(_slug text, _kind text, _user uuid, _amount numeric, _reference text)
returns timestamptz language plpgsql security definer set search_path to 'public' as $fn$
declare v public.company_pages; v_from timestamptz; v_until timestamptz; v_name text; v_dates text;
begin
  perform pg_advisory_xact_lock(hashtext('company_position_' || _kind));
  select * into v from public.company_pages where slug = _slug;
  if not found or v.owner_id is null or v.owner_id <> _user then raise exception 'This company page has no such manager.'; end if;
  select greatest(now(), max(ends_at)) into v_from from public.company_positions
   where kind = _kind and ends_at > now() and (slug = _slug or _kind <> 'featured');
  v_from := coalesce(v_from, now());
  v_until := v_from + interval '1 month';
  insert into public.company_positions (slug, kind, user_id, amount, reference, starts_at, ends_at)
  values (_slug, _kind, _user, _amount, _reference, v_from, v_until);
  v_name := case _kind when 'featured' then 'Featured company' else 'Position ' || right(_kind, 1) end;
  v_dates := to_char(v_from at time zone 'Africa/Nairobi', 'DD Mon YYYY') || ' to ' || to_char(v_until at time zone 'Africa/Nairobi', 'DD Mon YYYY');
  begin
    insert into public.notifications (user_id, type, title, body, link)
    values (_user, 'company_position', 'Payment received', v.company || ': ' || v_name || ', ' || v_dates, '/dashboard/company-page');
    perform public.email_party('claim_update', _user, gen_random_uuid(), '/dashboard/company-page', jsonb_build_object(
      'heading', 'Payment received, thank you', 'company', v.company, 'item', v_name, 'paid', 'KSh ' || to_char(_amount, 'FM999,999,999'),
      'receipt', _reference, 'until', to_char(v_until at time zone 'Africa/Nairobi', 'DD Mon YYYY'),
      'message', v_name || ': ' || v_dates || '. Your company is marked as Sponsored, so visitors know it is a paid position.'));
  exception when others then raise warning 'position alert failed: %', sqlerrm;
  end;
  return v_until;
end $fn$;
revoke all on function public.apply_company_position(text, text, uuid, numeric, text) from public, anon, authenticated;
grant execute on function public.apply_company_position(text, text, uuid, numeric, text) to service_role;

create or replace function public.remind_company_positions()
returns integer language plpgsql security definer set search_path to 'public' as $fn$
declare r record; v_stage text; v_head text; v_name text; n integer := 0;
begin
  for r in select p.*, c.company, c.owner_id from public.company_positions p join public.company_pages c on c.slug = p.slug
            where c.owner_id = p.user_id and p.ends_at < now() + interval '3 days' and p.ends_at > now() - interval '7 days'
              -- A later month is already paid for.
              and not exists (select 1 from public.company_positions q where q.slug = p.slug and q.kind = p.kind and q.ends_at > p.ends_at) loop
    v_stage := case when r.ends_at <= now() then 'ended' else 'soon' end;
    continue when r.last_reminder is not distinct from v_stage;
    v_name := case r.kind when 'featured' then 'Featured company' else 'Position ' || right(r.kind, 1) end;
    v_head := v_name || case v_stage when 'ended' then ' has ended' else ' ends soon' end;
    update public.company_positions set last_reminder = v_stage where id = r.id;
    insert into public.notifications (user_id, type, title, body, link)
    values (r.owner_id, 'company_position', v_head, r.company || ': pay for another month to keep it.', '/dashboard/company-page');
    perform public.email_party('claim_update', r.owner_id, gen_random_uuid(), '/dashboard/company-page', jsonb_build_object(
      'heading', v_head, 'company', r.company, 'until', to_char(r.ends_at at time zone 'Africa/Nairobi', 'DD Mon YYYY'),
      'message', case v_stage when 'ended' then 'Another company can now take this position. You can pay for another month if it is still free.'
                              else 'Pay for another month before this date to keep your position.' end));
    n := n + 1;
  end loop;
  return n;
end $fn$;
revoke all on function public.remind_company_positions() from public, anon, authenticated;
select cron.schedule('company-position-reminders', '5 6 * * *', $c$SELECT public.remind_company_positions();$c$);

-- 3. Monthly report.
create table public.company_report_log (slug text not null, month date not null, sent_at timestamptz not null default now(), primary key (slug, month));
alter table public.company_report_log enable row level security;
revoke all on public.company_report_log from public, anon, authenticated;

create or replace function public.company_counts(_company text, _from date, _to date)
returns jsonb language sql stable security definer set search_path to 'public' as $fn$
  select jsonb_build_object('view', coalesce(sum(clicks) filter (where action = 'view'), 0), 'call', coalesce(sum(clicks) filter (where action = 'call'), 0),
    'website', coalesce(sum(clicks) filter (where action = 'website'), 0), 'email', coalesce(sum(clicks) filter (where action = 'email'), 0),
    'enquiry', coalesce(sum(clicks) filter (where action = 'enquiry'), 0))
  from public.company_clicks where company = _company and day >= _from and day < _to;
$fn$;
revoke all on function public.company_counts(text, date, date) from public, anon, authenticated;

create or replace function public.email_company_report(_company text, _recipient uuid, _month date, _sample boolean default false)
returns void language plpgsql security definer set search_path to 'public' as $fn$
declare c jsonb := public.company_counts(_company, _month, (_month + interval '1 month')::date);
  p jsonb := public.company_counts(_company, (_month - interval '1 month')::date, _month);
  v_prev text := to_char(_month - interval '1 month', 'FMMonth'); v_facts jsonb := '[]'; k text[]; v_total int;
begin
  foreach k slice 1 in array array[['view','Visits to your page'],['call','Pressed your phone number'],['website','Opened your website'],['email','Pressed your email'],['enquiry','Sent an enquiry']] loop
    v_facts := v_facts || jsonb_build_array(jsonb_build_array(k[2], (c->>k[1]) || case when _month > date '2026-12-01' then ' (' || v_prev || ': ' || (p->>k[1]) || ')' else '' end));
  end loop;
  select sum(value::int) into v_total from jsonb_each_text(c);
  perform public.email_party('company_report', _recipient, gen_random_uuid(), case when _sample then '/admin/company-clicks' else '/dashboard/company-page' end, jsonb_build_object(
    'heading', case when _sample then 'Sample report for ' else 'Your Foxwood report for ' end || to_char(_month, 'FMMonth YYYY'),
    'company', _company, 'facts', v_facts,
    'message', concat_ws(E'\n\n',
      case when v_total = 0 then 'No visitors were counted this month. Share your Foxwood page on WhatsApp and Facebook so more people see it.'
           else 'Foxwood staff and your own visits are not counted, and the same person counts once per visit.' end,
      case when _month = date '2026-12-01' then 'We started counting page visits on 20 December 2026, so December is not a full month.' end,
      case when not _sample then 'You can change your photos, contacts and description any time from your dashboard.' end)));
end $fn$;
revoke all on function public.email_company_report(text, uuid, date, boolean) from public, anon, authenticated;

-- Last month's report, once, to every company that was paying during that month.
create or replace function public.send_company_reports()
returns integer language plpgsql security definer set search_path to 'public' as $fn$
declare v_month date := (date_trunc('month', now() at time zone 'Africa/Nairobi') - interval '1 month')::date; v_start timestamptz; v_end timestamptz; r record; n integer := 0;
begin
  v_start := v_month::timestamp at time zone 'Africa/Nairobi';
  v_end := (v_month + interval '1 month') at time zone 'Africa/Nairobi';
  for r in select c.slug, c.company, c.owner_id from public.company_pages c where c.owner_id is not null
            and (exists (select 1 from public.company_payments y where y.slug = c.slug and y.user_id = c.owner_id and y.created_at < v_end and y.paid_until > v_start)
              or exists (select 1 from public.company_positions q where q.slug = c.slug and q.user_id = c.owner_id and q.starts_at < v_end and q.ends_at > v_start)) loop
    insert into public.company_report_log (slug, month) values (r.slug, v_month) on conflict do nothing;
    continue when not found;
    perform public.email_company_report(r.company, r.owner_id, v_month);
    insert into public.notifications (user_id, type, title, body, link)
    values (r.owner_id, 'company_report', 'Your report for ' || to_char(v_month, 'FMMonth') || ' is ready', r.company || ': see how many people viewed and contacted you.', '/dashboard/company-page');
    n := n + 1;
  end loop;
  return n;
end $fn$;
revoke all on function public.send_company_reports() from public, anon, authenticated;
-- 8 am in Kenya on the first day of each month.
select cron.schedule('company-monthly-reports', '0 5 1 * *', $c$SELECT public.send_company_reports();$c$);

-- The same numbers on the company's own dashboard.
create or replace function public.my_company_report(_slug text)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $fn$
declare v_company text; v_this date := date_trunc('month', now() at time zone 'Africa/Nairobi')::date;
begin
  select company into v_company from public.company_pages where slug = _slug and (owner_id = auth.uid() or public.has_role(auth.uid(), 'admin'));
  if v_company is null then raise exception 'You do not manage this company.'; end if;
  return jsonb_build_object('this_month', public.company_counts(v_company, v_this, (v_this + interval '1 month')::date),
    'last_month', public.company_counts(v_company, (v_this - interval '1 month')::date, v_this));
end $fn$;
revoke all on function public.my_company_report(text) from public, anon;
grant execute on function public.my_company_report(text) to authenticated;

-- Staff can email themselves a sample, to show a company what it will get.
create or replace function public.admin_sample_company_report(_company text)
returns void language plpgsql security definer set search_path to 'public' as $fn$
begin
  if auth.uid() is null or not public.has_role(auth.uid(), 'admin') then raise exception 'Admins only'; end if;
  if (select count(*) from public.email_outbox where kind = 'company_report' and payload->>'heading' like 'Sample%' and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'You have sent many samples. Please wait an hour.';
  end if;
  perform public.email_company_report(left(_company, 120), auth.uid(), date_trunc('month', now() at time zone 'Africa/Nairobi')::date, true);
end $fn$;
revoke all on function public.admin_sample_company_report(text) from public, anon;
grant execute on function public.admin_sample_company_report(text) to authenticated;

alter table public.email_outbox drop constraint email_outbox_kind_check;
alter table public.email_outbox add constraint email_outbox_kind_check check (kind = any (array['enquiry','viewing','viewing_update','offer','offer_update','message','chat','claim','claim_update','payment','payment_update','company_report','test']));

create or replace function public.submit_till_code(_checkout text, _code text)
returns text language plpgsql security definer set search_path to 'public' as $$
declare
  t public.mpesa_transactions; v_code text := upper(regexp_replace(coalesce(_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_email text; v_name text; v_item text; v_prop jsonb;
begin
  if auth.uid() is null then raise exception 'Please sign in first.'; end if;
  if v_code !~ '^[A-Z][A-Z0-9]{9}$' then
    raise exception 'The M-Pesa code has 10 letters and numbers. Copy it from the M-Pesa message.';
  end if;
  select * into t from public.mpesa_transactions
   where checkout_request_id = _checkout and checkout_request_id like 'till-%' and user_id = auth.uid() for update;
  if not found then raise exception 'Payment not found.'; end if;
  if t.status <> 'pending' then raise exception 'This payment has already been checked.'; end if;
  if exists (select 1 from public.mpesa_transactions where upper(mpesa_receipt) = v_code)
     or exists (select 1 from public.company_payments where upper(reference) = v_code) then
    raise exception 'That M-Pesa code has already been used.';
  end if;
  if t.claimed_code is not distinct from v_code then return v_code; end if;
  update public.mpesa_transactions set claimed_code = v_code, claimed_at = now() where id = t.id;

  -- Tell staff once. A corrected code a moment later does not send another email.
  if t.claimed_at is null or t.claimed_at < now() - interval '30 minutes' then
    begin
      select email into v_email from auth.users where id = t.user_id;
      select nullif(full_name, '') into v_name from public.profiles where id = t.user_id;
      v_item := case when t.tier = 'company_page' then 'Company page, 1 month'
                     when t.tier = 'company_featured' then 'Featured company, 1 month'
                     when t.tier like 'company_top_' then 'Directory position ' || right(t.tier, 1) || ', 1 month'
                     when t.tier = 'agent_verification_sub' then 'Verified badge, 30 days'
                     when t.purpose = 'upgrade_tier' then 'Agent plan' when t.purpose = 'listing_package' then 'Listing package'
                     when t.purpose = 'feature_listing' then 'Featured listing' when t.purpose = 'advertisement' then 'Advert'
                     when t.purpose = 'blog_submission' then 'Blog post' when t.purpose = 'verification_fee' then 'Property check'
                     else 'Payment' end;
      v_prop := case when t.property_id is not null then public.alert_property(t.property_id::text) end;
      perform public.queue_alert('payment', null, v_email, 'A payment needs your check',
        'KSh ' || to_char(t.amount, 'FM999,999,999') || ' from ' || coalesce(v_name, v_email, 'a customer') || ', code ' || v_code,
        jsonb_build_object('ref', t.id, 'heading', 'A payment needs your check', 'item', v_item, 'name', coalesce(v_name, v_email),
          'phone', t.phone_number, 'email', v_email, 'paid', 'KSh ' || to_char(t.amount, 'FM999,999,999'), 'receipt', v_code,
          'property', v_prop->>'property', 'location', v_prop->>'location',
          'message', 'Find this code and amount in the M-Pesa messages of the till before you press Confirm.'),
        '/admin/payments');
    exception when others then raise warning 'payment alert failed: %', sqlerrm;
    end;
  end if;
  return v_code;
end $$;
