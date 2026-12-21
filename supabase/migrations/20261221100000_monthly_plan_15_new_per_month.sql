-- Monthly plan: strictly 15 NEW listings per paid month. Listings stay live while the plan is paid.

create table if not exists public.monthly_listing_uses (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  property_id uuid not null,
  period_start timestamptz not null,
  used_at timestamptz not null default now(),
  unique (property_id, period_start)
);
create index if not exists monthly_listing_uses_user on public.monthly_listing_uses (user_id, period_start);
alter table public.monthly_listing_uses enable row level security;
drop policy if exists "own monthly listings" on public.monthly_listing_uses;
create policy "own monthly listings" on public.monthly_listing_uses for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

-- Start of the paid month we are in now. Paid months run back to back up to the plan's end date.
create or replace function public.monthly_period_start(_user uuid)
returns timestamptz language plpgsql stable security definer set search_path to 'public' as $$
declare v_until timestamptz := public.monthly_plan_until(_user); s timestamptz;
begin
  if v_until is null then return null; end if;
  s := v_until - interval '1 month';
  while s > now() loop s := s - interval '1 month'; end loop;
  return s;
end $$;

create or replace function public.monthly_used(_user uuid)
returns int language sql stable security definer set search_path to 'public' as $$
  select count(*)::int from public.monthly_listing_uses where user_id = _user and period_start = public.monthly_period_start(_user);
$$;

create or replace function public.my_listing_allowance()
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'free_left', greatest(0, 2 - (select count(*) from public.free_listing_uses where user_id = auth.uid())),
    'plan_until', public.monthly_plan_until(auth.uid()),
    'period_start', public.monthly_period_start(auth.uid()),
    'plan_used', coalesce(public.monthly_used(auth.uid()), 0),
    'plan_limit', 15);
$$;

create or replace function public.start_listing(_property uuid)
returns text language plpgsql security definer set search_path to 'public' as $$
declare v_user uuid := auth.uid(); v_status text; v_plan text; v_period timestamptz;
begin
  if v_user is null then raise exception 'Please sign in first.'; end if;
  perform 1 from public.profiles where id = v_user for update;
  select status, listing_plan into v_status, v_plan from public.properties where id = _property and owner_id = v_user for update;
  if v_status is null then raise exception 'Property not found.'; end if;
  if v_status not in ('draft', 'pending_payment', 'expired', 'archived', 'rejected') then raise exception 'This property is already sent for approval.'; end if;
  perform set_config('foxwood.trusted', 'on', true);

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

  v_period := public.monthly_period_start(v_user);
  if v_period is not null then
    -- Already counted this month (for example sent again after a rejection): no new slot used.
    if exists (select 1 from public.monthly_listing_uses where property_id = _property and period_start = v_period) then
      update public.properties set listing_plan = 'monthly', status = 'pending' where id = _property;
      perform set_config('foxwood.trusted', 'off', true);
      return 'monthly';
    end if;
    if public.monthly_used(v_user) < 15 then
      insert into public.monthly_listing_uses (user_id, property_id, period_start) values (v_user, _property, v_period);
      update public.properties set listing_plan = 'monthly', status = 'pending' where id = _property;
      perform set_config('foxwood.trusted', 'off', true);
      return 'monthly';
    end if;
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

-- Going live on the monthly plan needs the plan to be paid; the 15-a-month count is kept by start_listing.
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

update public.tier_plans set perks =
  '["15 new listings every month","Your listings stay live while the plan is paid","Manage your company page in the directory","About KSh 200 per listing"]'::jsonb
 where slug = 'monthly';
