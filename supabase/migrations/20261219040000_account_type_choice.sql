-- People choose "Customer" or "Agent / Company" when they sign up.
-- Only the 'agent' role can be chosen here; any other value is ignored.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_ref_code text := NEW.raw_user_meta_data->>'referred_by_code';
  v_ref_id uuid;
  v_agent boolean := coalesce(NEW.raw_user_meta_data->>'account_type', '') = 'agent';
begin
  if v_ref_code is not null and v_ref_code <> '' then
    select id into v_ref_id from public.profiles where referral_code = upper(v_ref_code) limit 1;
  end if;
  insert into public.profiles (id, full_name, avatar_url, referral_code, referred_by, company_name)
  values (
    NEW.id,
    coalesce(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
    NEW.raw_user_meta_data->>'avatar_url',
    public.generate_referral_code(),
    v_ref_id,
    case when v_agent then left(nullif(trim(NEW.raw_user_meta_data->>'company_name'), ''), 120) end
  );
  insert into public.user_roles (user_id, role) values (NEW.id, 'user');
  if v_agent then
    insert into public.user_roles (user_id, role) values (NEW.id, 'agent') on conflict do nothing;
  end if;
  return NEW;
end;
$function$;

-- A signed-in customer turns their own account into an agent / company account.
create or replace function public.become_agent(_company text default null)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if exists (select 1 from public.profiles p where p.id = auth.uid() and p.suspended) then
    raise exception 'This account is suspended. Contact Foxwood for help.' using errcode = '42501';
  end if;
  insert into public.user_roles (user_id, role) values (auth.uid(), 'agent'::public.app_role) on conflict do nothing;
  if nullif(trim(_company), '') is not null then
    update public.profiles set company_name = left(trim(_company), 120) where id = auth.uid();
  end if;
end $$;
revoke all on function public.become_agent(text) from public, anon;
grant execute on function public.become_agent(text) to authenticated;
