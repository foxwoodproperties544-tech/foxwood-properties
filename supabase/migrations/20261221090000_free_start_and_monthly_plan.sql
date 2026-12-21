-- Free start (2 listings once, 10 days each) and the KSh 3,000 monthly plan (up to 15 live listings).

alter table public.properties add column if not exists listing_plan text
  check (listing_plan in ('free_start', 'monthly'));

-- One row per listing that used a free start. Kept when the listing is deleted, so the 2 free listings are given only once.
create table if not exists public.free_listing_uses (
  property_id uuid primary key,
  user_id uuid not null,
  used_at timestamptz not null default now()
);
create index if not exists free_listing_uses_user on public.free_listing_uses (user_id);
alter table public.free_listing_uses enable row level security;
drop policy if exists "own free listings" on public.free_listing_uses;
create policy "own free listings" on public.free_listing_uses for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

-- The single monthly plan replaces the old Basic/Pro/Elite/Founding plans (nobody holds them).
update public.tier_plans set active = false where slug in ('basic', 'pro', 'elite', 'founding');
update public.tier_plans set listing_quota = 0, perks = '["2 free listings when you join, 10 days each"]'::jsonb where slug = 'free';
insert into public.tier_plans (name, slug, perks, price, active, highlight, sort_order, duration_days, listing_quota)
values ('Monthly plan', 'monthly',
  '["Up to 15 listings live at the same time","Listings stay live while the plan is paid","Manage your company page in the directory","About KSh 200 per listing a month"]'::jsonb,
  3000, true, true, 1, 30, 15)
on conflict (slug) do update set price = 3000, active = true, highlight = true, duration_days = 30, listing_quota = 15, perks = excluded.perks, name = excluded.name;

create or replace function public.monthly_plan_until(_user uuid)
returns timestamptz language sql stable security definer set search_path to 'public' as $$
  select case when tier = 'monthly' and tier_expires_at > now() then tier_expires_at end from public.profiles where id = _user;
$$;

-- What this person can still list without paying.
create or replace function public.my_listing_allowance()
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'free_left', greatest(0, 2 - (select count(*) from public.free_listing_uses where user_id = auth.uid())),
    'plan_until', public.monthly_plan_until(auth.uid()),
    'plan_used', (select count(*) from public.properties where owner_id = auth.uid() and listing_plan = 'monthly' and status in ('pending', 'published')),
    'plan_limit', 15);
$$;
grant execute on function public.my_listing_allowance() to authenticated;

-- Sends a listing for approval using the monthly plan, or one of the 2 free listings.
-- Returns 'package', 'monthly', 'free_start' or 'needs_payment'.
create or replace function public.start_listing(_property uuid)
returns text language plpgsql security definer set search_path to 'public' as $$
declare v_user uuid := auth.uid(); v_status text; v_until timestamptz;
begin
  if v_user is null then raise exception 'Please sign in first.'; end if;
  perform 1 from public.profiles where id = v_user for update;  -- one listing decision at a time per person
  select status into v_status from public.properties where id = _property and owner_id = v_user for update;
  if v_status is null then raise exception 'Property not found.'; end if;
  if v_status not in ('draft', 'pending_payment', 'expired', 'archived', 'rejected') then raise exception 'This property is already sent for approval.'; end if;
  perform set_config('foxwood.trusted', 'on', true);

  -- Already paid for: a package still running, or a free listing that never went live.
  if exists (select 1 from public.property_package_purchases pp where pp.property_id = _property and pp.status = 'active'
               and (pp.expires_at is null or pp.expires_at > now())) then
    update public.properties set listing_plan = null, status = 'pending' where id = _property;
    perform set_config('foxwood.trusted', 'off', true);
    return 'package';
  end if;
  if exists (select 1 from public.properties where id = _property and listing_plan = 'free_start' and published_at is null) then
    update public.properties set status = 'pending' where id = _property;
    perform set_config('foxwood.trusted', 'off', true);
    return 'free_start';
  end if;

  v_until := public.monthly_plan_until(v_user);
  if v_until is not null and (select count(*) from public.properties
       where owner_id = v_user and listing_plan = 'monthly' and status in ('pending', 'published') and id <> _property) < 15 then
    update public.properties set listing_plan = 'monthly', status = 'pending' where id = _property;
    perform set_config('foxwood.trusted', 'off', true);
    return 'monthly';
  end if;

  if not exists (select 1 from public.free_listing_uses where property_id = _property)
     and (select count(*) from public.free_listing_uses where user_id = v_user) < 2 then
    insert into public.free_listing_uses (property_id, user_id) values (_property, v_user);
    update public.properties set listing_plan = 'free_start', status = 'pending' where id = _property;
    perform set_config('foxwood.trusted', 'off', true);
    return 'free_start';
  end if;

  update public.properties set listing_plan = null, status = 'pending_payment' where id = _property;
  perform set_config('foxwood.trusted', 'off', true);
  return 'needs_payment';
end $$;
grant execute on function public.start_listing(uuid) to authenticated;

-- Owners cannot give themselves a free or monthly listing, or send a listing for approval without paying.
create or replace function public.guard_property_privileged_columns()
returns trigger language plpgsql security definer set search_path to 'public' as $function$
begin
  if auth.uid() is null or public.has_role(auth.uid(), 'admin') or current_setting('foxwood.trusted', true) = 'on' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.verified := false; new.verified_at := null; new.verified_by := null;
    new.featured := false; new.is_featured := false; new.featured_until := null;
    new.published_at := null; new.expires_at := null; new.listing_plan := null;
    if new.status is null or new.status not in ('draft','pending_payment') then new.status := 'draft'; end if;
    return new;
  end if;
  new.owner_id := old.owner_id;
  new.verified := old.verified; new.verified_at := old.verified_at; new.verified_by := old.verified_by;
  new.featured := old.featured; new.is_featured := old.is_featured; new.featured_until := old.featured_until;
  new.expires_at := old.expires_at; new.listing_plan := old.listing_plan;
  if new.published_at is not null then new.published_at := old.published_at; end if;
  if new.status is distinct from old.status
     and (new.status is null or new.status not in ('draft','pending_payment','archived')) then
    new.status := old.status;
  end if;
  return new;
end; $function$;

-- When a listing goes live: check it is paid for, and set when it ends.
create or replace function public.enforce_listing_quota()
returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare v_until timestamptz;
begin
  if new.status is distinct from 'published' then return new; end if;
  if tg_op = 'UPDATE' and old.status = 'published' then return new; end if;
  if exists (select 1 from public.property_package_purchases pp where pp.property_id = new.id and pp.status = 'active'
               and (pp.expires_at is null or pp.expires_at > now())) then return new; end if;
  if new.listing_plan = 'monthly' then
    v_until := public.monthly_plan_until(new.owner_id);
    if v_until is null then raise exception 'The owner''s monthly plan has ended. They need to renew it, or choose a package.'; end if;
    if (select count(*) from public.properties where owner_id = new.owner_id and listing_plan = 'monthly'
          and status = 'published' and id <> new.id) >= 15 then
      raise exception 'The owner already has 15 live listings on the monthly plan.';
    end if;
    new.expires_at := v_until;
    return new;
  end if;
  if new.listing_plan = 'free_start' then
    if tg_op = 'UPDATE' and old.published_at is not null then
      raise exception 'This listing''s 10 free days are over. The owner needs a package or the monthly plan.';
    end if;
    new.expires_at := now() + interval '10 days';
    return new;
  end if;
  if public.has_role(new.owner_id, 'admin') then return new; end if;
  raise exception 'This listing is not paid for yet. The owner needs a package, the monthly plan or a free listing.';
end $function$;

-- Adds one month to the plan. Company pages and live listings on the plan move to the same date.
create or replace function public.extend_monthly_plan(_user uuid)
returns timestamptz language plpgsql security definer set search_path to 'public' as $$
declare v_until timestamptz;
begin
  select greatest(now(), coalesce(public.monthly_plan_until(_user), now()),
                  coalesce((select max(paid_until) from public.company_pages where owner_id = _user), now())) + interval '1 month'
    into v_until;
  update public.profiles set tier = 'monthly', tier_expires_at = v_until, listing_quota = 15, pending_tier = null,
         subscription_suspended = false, last_expiry_reminder_days = null,
         subscription_started_at = case when tier = 'monthly' and tier_expires_at > now() then subscription_started_at else now() end
   where id = _user;
  update public.company_pages set paid_until = v_until, last_reminder = null where owner_id = _user;
  update public.properties set expires_at = v_until
   where owner_id = _user and listing_plan = 'monthly' and status = 'published';
  insert into public.user_roles (user_id, role) values (_user, 'agent') on conflict do nothing;
  return v_until;
end $$;
revoke execute on function public.extend_monthly_plan(uuid) from public, anon, authenticated;

-- Company page payments are the same KSh 3,000 monthly plan.
create or replace function public.apply_company_payment(_slug text, _user uuid, _amount numeric, _method text, _reference text, _by uuid default null)
returns timestamptz language plpgsql security definer set search_path to 'public' as $function$
declare v public.company_pages; v_until timestamptz; v_when text;
begin
  select * into v from public.company_pages where slug = _slug for update;
  if not found or v.owner_id is null or v.owner_id <> _user then raise exception 'This company page has no such manager.'; end if;
  v_until := public.extend_monthly_plan(_user);
  insert into public.company_payments (slug, user_id, amount, method, reference, paid_until, recorded_by)
  values (_slug, _user, _amount, _method, btrim(_reference), v_until, _by);
  v_when := to_char(v_until at time zone 'Africa/Nairobi', 'DD Mon YYYY');
  begin
    insert into public.notifications (user_id, type, title, body, link)
    values (_user, 'company_payment', 'Payment received', v.company || ': your monthly plan runs until ' || v_when || '. You can manage your page and list up to 15 properties.', '/dashboard/company-page');
    perform public.email_party('claim_update', _user, gen_random_uuid(), '/dashboard/company-page', jsonb_build_object(
      'heading', 'Payment received, thank you', 'company', v.company, 'paid', 'KSh ' || to_char(_amount, 'FM999,999,999'),
      'receipt', btrim(_reference), 'until', v_when,
      'message', 'Your monthly plan is active. You can change your page and have up to 15 listings live.'));
  exception when others then raise warning 'payment alert failed: %', sqlerrm;
  end;
  return v_until;
end; $function$;

-- A company page given to someone who already pays the monthly plan is open straight away.
create or replace function public.company_page_follows_plan()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_until timestamptz;
begin
  if new.owner_id is not null and new.owner_id is distinct from old.owner_id then
    v_until := public.monthly_plan_until(new.owner_id);
    if v_until is not null and (new.paid_until is null or new.paid_until < v_until) then new.paid_until := v_until; end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_company_page_follows_plan on public.company_pages;
create trigger trg_company_page_follows_plan before update of owner_id on public.company_pages
  for each row execute function public.company_page_follows_plan();

-- Package listings are paid by the package, not a free or monthly listing.
create or replace function public.use_package_slot(_user uuid, _property uuid, _txn uuid)
returns timestamptz language plpgsql security definer set search_path to 'public' as $function$
declare s record; v_status text;
begin
  perform 1 from public.mpesa_transactions where id = _txn and user_id = _user for update;
  select * into s from public.package_slots(_user) x where x.txn_id = _txn;
  if not found then raise exception 'This package has no listings left. Please choose a package.'; end if;
  select status into v_status from public.properties where id = _property and owner_id = _user for update;
  if v_status is null then raise exception 'Property not found.'; end if;
  if v_status not in ('draft', 'pending_payment', 'expired', 'archived', 'rejected') then raise exception 'This property does not need a package now.'; end if;
  insert into public.property_package_purchases (property_id, package_id, owner_id, mpesa_transaction_id, amount_paid, status, activated_at, expires_at)
  values (_property, s.package_id, _user, _txn, 0, 'active', now(), s.until);
  update public.properties set status = 'pending', listing_plan = null, featured = s.featured, is_featured = s.featured,
         featured_until = case when s.featured then s.until end
   where id = _property;
  return s.until;
end $function$;

-- Listings past their end date leave the site; owners get a warning 3 days before.
select cron.unschedule('archive-expired-listings') where exists (select 1 from cron.job where jobname = 'archive-expired-listings');
select cron.schedule('archive-expired-listings', '10 * * * *', 'select public.archive_expired_listings();');
