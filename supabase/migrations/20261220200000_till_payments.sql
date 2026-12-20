-- Paying a till by hand: the customer sends the M-Pesa code, staff check it and confirm.
-- Also: one package payment covers as many listings as the package promises.

-- package_id also holds blog packages, so it cannot point at listing_packages only.
alter table public.mpesa_transactions drop constraint if exists mpesa_transactions_package_id_fkey;
alter table public.mpesa_transactions
  add column if not exists claimed_code text,
  add column if not exists claimed_at timestamptz,
  add column if not exists decided_by uuid,
  add column if not exists package_until timestamptz;
create index if not exists mpesa_transactions_claimed_idx on public.mpesa_transactions (claimed_at) where claimed_code is not null;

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
revoke all on function public.submit_till_code(text, text) from public, anon;
grant execute on function public.submit_till_code(text, text) to authenticated;

-- A receipt used for any payment cannot be recorded again for a company page.
create or replace function public.record_company_payment(_slug text, _reference text)
returns timestamptz language plpgsql security definer set search_path to 'public' as $$
declare v_owner uuid;
begin
  if auth.uid() is null or not public.has_role(auth.uid(), 'admin') then raise exception 'Admins only'; end if;
  if char_length(btrim(coalesce(_reference, ''))) not between 6 and 40 then raise exception 'Enter the M-Pesa or bank receipt code.'; end if;
  if exists (select 1 from public.company_payments where upper(reference) = upper(btrim(_reference)))
     or exists (select 1 from public.mpesa_transactions where upper(mpesa_receipt) = upper(btrim(_reference))) then
    raise exception 'That receipt code has already been used.';
  end if;
  select owner_id into v_owner from public.company_pages where slug = _slug;
  if v_owner is null then raise exception 'Nobody manages this company yet. Approve a claim first.'; end if;
  return public.apply_company_payment(_slug, v_owner, 3000, 'recorded', _reference, auth.uid());
end $$;

-- Packages with listings left, for the server only.
create or replace function public.package_slots(_user uuid)
returns table (txn_id uuid, package_id uuid, package_name text, slots_left integer, until timestamptz, featured boolean)
language sql stable security definer set search_path to 'public' as $$
  select t.id, p.id, p.name, (p.max_listings - count(pp.id))::int, t.package_until, p.is_featured
    from public.mpesa_transactions t
    join public.listing_packages p on p.id = t.package_id
    left join public.property_package_purchases pp on pp.mpesa_transaction_id = t.id and pp.status = 'active'
   where t.user_id = _user and t.purpose = 'listing_package' and t.status = 'success' and t.package_until > now()
   group by t.id, p.id
  having p.max_listings > count(pp.id)
   order by t.package_until;
$$;

create or replace function public.use_package_slot(_user uuid, _property uuid, _txn uuid)
returns timestamptz language plpgsql security definer set search_path to 'public' as $$
declare s record; v_status text;
begin
  perform 1 from public.mpesa_transactions where id = _txn and user_id = _user for update;
  select * into s from public.package_slots(_user) x where x.txn_id = _txn;
  if not found then raise exception 'This package has no listings left. Please choose a package.'; end if;
  select status into v_status from public.properties where id = _property and owner_id = _user for update;
  if v_status is null then raise exception 'Property not found.'; end if;
  if v_status not in ('draft', 'pending_payment', 'expired', 'archived') then raise exception 'This property does not need a package now.'; end if;
  insert into public.property_package_purchases (property_id, package_id, owner_id, mpesa_transaction_id, amount_paid, status, activated_at, expires_at)
  values (_property, s.package_id, _user, _txn, 0, 'active', now(), s.until);
  update public.properties set status = 'pending', featured = s.featured, is_featured = s.featured,
         featured_until = case when s.featured then s.until end
   where id = _property;
  return s.until;
end $$;
revoke all on function public.package_slots(uuid), public.use_package_slot(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.package_slots(uuid), public.use_package_slot(uuid, uuid, uuid) to service_role;

-- A listing covered by a package does not count against the free limit of the owner's account.
create or replace function public.enforce_listing_quota()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_tier text; v_quota int; v_active_count int;
begin
  if new.status is distinct from 'published' then return new; end if;
  if tg_op = 'UPDATE' and old.status = 'published' then return new; end if;
  if exists (select 1 from public.property_package_purchases pp where pp.property_id = new.id and pp.status = 'active'
               and (pp.expires_at is null or pp.expires_at > now())) then return new; end if;
  select tier, listing_quota into v_tier, v_quota from public.profiles where id = new.owner_id;
  if v_quota is null or v_quota <= 0 then return new; end if;
  select count(*) into v_active_count from public.properties p
   where p.owner_id = new.owner_id and p.status = 'published' and p.id <> new.id
     and not exists (select 1 from public.property_package_purchases pp where pp.property_id = p.id and pp.status = 'active'
                       and (pp.expires_at is null or pp.expires_at > now()));
  if v_active_count >= v_quota then
    raise exception 'Listing quota reached: % of % published listings for tier "%".  Upgrade or unpublish an existing listing before approving another.',
      v_active_count, v_quota, coalesce(v_tier, 'free');
  end if;
  return new;
end $$;

-- Payments started but never paid are closed after a week.
select cron.schedule('close-unpaid-till-payments', '20 0 * * *', $$
  update public.mpesa_transactions set status = 'cancelled', result_desc = 'Not paid'
   where status = 'pending' and checkout_request_id like 'till-%' and claimed_code is null and created_at < now() - interval '7 days' $$);

alter table public.email_outbox drop constraint email_outbox_kind_check;
alter table public.email_outbox add constraint email_outbox_kind_check check (kind = any (array['enquiry','viewing','viewing_update','offer','offer_update','message','chat','claim','claim_update','payment','payment_update','test']));
