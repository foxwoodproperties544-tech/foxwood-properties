-- Activities that still told nobody: new accounts, new agents, agents asking to be verified, newsletter sign-ups,
-- published reviews, viewing feedback, leads given to a colleague, property check updates and follow-ups that are due.
-- A problem in here never stops the activity itself.
alter table public.lead_follow_ups add column if not exists reminded_at timestamptz;

create or replace function public.notify_people() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare v_name text; v_email text; v_user uuid; v_title text;
begin
  begin
    if tg_table_schema = 'auth' and tg_table_name = 'users' then
      -- Only once the email address is confirmed, so made-up addresses never ring.
      if new.email_confirmed_at is not null and (tg_op = 'INSERT' or old.email_confirmed_at is null) then
        select nullif(full_name, '') into v_name from public.profiles where id = new.id;
        perform public.tell_admins('account_new', 'New account: ' || left(coalesce(v_name, new.email, 'someone'), 80),
          concat_ws('. ', case when exists (select 1 from public.user_roles where user_id = new.id and role = 'agent') then 'Agent or company' else 'Customer' end,
            new.email, case when new.raw_app_meta_data->>'provider' = 'google' then 'Signed up with Google' end),
          '/admin/users?id=' || new.id);
      end if;

    elsif tg_table_name = 'user_roles' then
      -- Someone who already had an account chose to become an agent.
      if new.role = 'agent' and new.user_id = auth.uid() then
        select nullif(full_name, ''), nullif(company_name, '') into v_name, v_title from public.profiles where id = new.user_id;
        perform public.tell_admins('agent_new', left(coalesce(v_name, 'Someone'), 80) || ' is now an agent or company', v_title, '/admin/users?agent=' || new.user_id);
      end if;

    elsif tg_table_name = 'profiles' then
      if new.agent_verification_status = 'pending' and old.agent_verification_status is distinct from 'pending' then
        perform public.tell_admins('agent_verification_new', 'An agent asked to be verified', concat_ws(', ', nullif(new.full_name, ''), nullif(new.company_name, '')), '/admin/agents');
      end if;

    elsif tg_table_name = 'blog_newsletter_subscribers' then
      if (select count(distinct body) from public.notifications where type = 'newsletter_new' and created_at > now() - interval '1 hour') < 10 then
        perform public.tell_admins('newsletter_new', 'New newsletter subscriber', new.email, '/admin');
      end if;

    elsif tg_table_name = 'reviews' then
      if new.status = 'approved' and (tg_op = 'INSERT' or old.status is distinct from 'approved') then
        if new.target_type = 'agent' then
          v_user := new.target_id;
          perform public.tell_user(new.user_id, 'review_live', 'Your review is published', new.comment, '/agents/' || new.target_id);
          if v_user is distinct from new.user_id then
            perform public.tell_user(v_user, 'review_received', 'You have a new review: ' || new.rating || ' of 5', new.comment, '/agents/' || new.target_id);
          end if;
        else
          select owner_id, title into v_user, v_title from public.properties where id = new.target_id;
          perform public.tell_user(new.user_id, 'review_live', 'Your review is published', v_title, '/properties/' || new.target_id);
          if v_user is distinct from new.user_id then
            perform public.tell_user(v_user, 'review_received', 'New review of your listing: ' || new.rating || ' of 5', concat_ws(': ', v_title, new.comment), '/properties/' || new.target_id);
          end if;
        end if;
      elsif tg_op = 'UPDATE' and new.status = 'rejected' and old.status is distinct from 'rejected' then
        perform public.tell_user(new.user_id, 'review_rejected', 'Your review was not published', new.moderation_note, '/dashboard/account');
      end if;

    elsif tg_table_name = 'rental_applications' then
      if new.status = 'withdrawn' and old.status is distinct from 'withdrawn' then
        select title into v_title from public.properties where id = new.property_id;
        perform public.tell_user(new.agent_id, 'rental_application_withdrawn_by_tenant', left(new.full_name, 80) || ' withdrew a rental application', v_title, '/dashboard/applications');
      end if;

    elsif tg_table_name = 'property_reports' then
      if new.status in ('resolved', 'dismissed') and old.status is distinct from new.status then
        perform public.tell_user(new.reporter_id, 'report_checked', 'We checked the listing you reported',
          case when new.status = 'resolved' then 'Thank you. We have acted on your report.' else 'Thank you. We found nothing that breaks our rules.' end, '/properties');
      end if;

    elsif tg_table_name = 'ad_campaigns' then
      if new.status = 'expired' and old.status is distinct from 'expired' then
        perform public.tell_user(new.owner_id, 'ad_expired', 'Your advert has ended', new.title || '. Renew it to show it again.', '/dashboard/my-ads');
      end if;

    elsif tg_table_name = 'properties' then
      if tg_op = 'UPDATE' and old.status = 'published' and new.status = 'expired' then
        perform public.tell_user(new.owner_id, 'listing_expired', 'Your listing has expired', new.title || '. Renew it to show it again.', '/dashboard');
      elsif tg_op = 'UPDATE' and old.status = 'published' and new.status in ('draft', 'archived') and auth.uid() is not null and auth.uid() is distinct from new.owner_id then
        perform public.tell_user(new.owner_id, 'listing_taken_down', 'Foxwood took your listing down', new.title || '. Contact Foxwood if you need help.', '/dashboard');
      elsif new.status = 'published' then
        -- Smart alerts that buyers set up. At most one per person for each change.
        v_email := case when tg_op = 'INSERT' or old.status = 'pending' then 'new'
                        when old.status is distinct from 'published' then case when old.published_at is null then 'new' else 'back' end
                        when new.price < old.price then 'drop' end;
        if v_email is not null then
          insert into public.notifications (user_id, type, title, body, link)
          select distinct a.user_id, 'smart_alert_' || v_email,
                 case v_email when 'new' then 'New listing that matches your alert' when 'back' then 'A listing is available again' else 'Price drop on a listing you may like' end,
                 left(new.title || ', KSh ' || to_char(new.price, 'FM999,999,999,999'), 300), '/properties/' || coalesce(new.slug, new.id::text)
            from public.property_alerts a
           where a.active and a.notify_in_app and a.user_id is distinct from new.owner_id
             and case v_email when 'new' then a.on_new_match when 'back' then a.on_relisted else a.on_price_drop end
             and (coalesce(a.filters->>'category', '') = '' or lower(a.filters->>'category') = lower(new.category))
             and (coalesce(a.filters->>'type', '') = '' or public.type_matches(a.filters->>'type', new.property_type))
             and (coalesce(a.filters->>'county', '') = '' or lower(a.filters->>'county') = lower(coalesce(new.county, '')))
             and (a.filters->>'minPrice' is null or new.price >= (a.filters->>'minPrice')::numeric)
             and (a.filters->>'maxPrice' is null or (a.filters->>'maxPrice')::numeric = 0 or new.price <= (a.filters->>'maxPrice')::numeric)
             and (a.filters->>'minBeds' is null or coalesce(new.bedrooms, 0) >= (a.filters->>'minBeds')::int)
             -- People who saved this listing already get their own price message.
             and not (v_email = 'drop' and exists (select 1 from public.favorites f where f.user_id = a.user_id and f.property_key in (new.id::text, coalesce(new.slug, ''))));
        end if;
      end if;

    elsif tg_table_name = 'viewing_feedback' then
      select p.owner_id, p.title into v_user, v_title from public.viewings v join public.properties p on p.id = v.property_id where v.id = new.viewing_id;
      perform public.tell_user(v_user, 'viewing_feedback', 'Feedback after a viewing: ' || new.rating || ' of 5', concat_ws(': ', v_title, new.comments), '/dashboard/viewings/' || new.viewing_id);

    elsif tg_table_name = 'leads' then
      if new.assigned_to is not null and new.assigned_to is distinct from new.owner_id
         and (tg_op = 'INSERT' or old.assigned_to is distinct from new.assigned_to) then
        perform public.tell_user(new.assigned_to, 'lead_assigned', 'A customer was given to you: ' || left(coalesce(new.contact_name, 'new lead'), 80), new.message, '/dashboard/leads/' || new.id);
      end if;

    elsif tg_table_name = 'due_diligence_requests' then
      if new.status is distinct from old.status then
        perform public.tell_user(new.user_id, 'due_diligence_update', 'Your property check is now ' || replace(new.status, '_', ' '), replace(new.service, '_', ' '), '/dashboard/buyer');
      end if;
    end if;
  exception when others then raise warning '% notification failed: %', tg_table_name, sqlerrm;
  end;
  return null;
end $$;

create or replace function public.remind_follow_ups() returns integer
language plpgsql security definer set search_path to 'public' as $$
declare n integer;
begin
  with due as (
    update public.lead_follow_ups set reminded_at = now()
     where completed_at is null and reminded_at is null and due_at <= now() and due_at > now() - interval '1 day'
    returning lead_id, coalesce(assigned_to, created_by) as who, title
  )
  insert into public.notifications (user_id, type, title, body, link)
  select d.who, 'follow_up_due', 'Follow-up due now: ' || left(d.title, 80), l.contact_name, '/dashboard/leads/' || d.lead_id
    from due d join public.leads l on l.id = d.lead_id where d.who is not null;
  get diagnostics n = row_count;
  return n;
end $$;
-- One reminder to both sides on the day before a confirmed viewing (or later that day if it was booked late).
create or replace function public.remind_viewings() returns integer
language plpgsql security definer set search_path to 'public' as $$
declare r record; n integer := 0; v_when text;
begin
  if extract(hour from now() at time zone 'Africa/Nairobi') not between 7 and 20 then return 0; end if;
  for r in select v.id, v.requester_id, v.requester_name, p.owner_id, p.title, coalesce(v.proposed_at, v.requested_at) as at
             from public.viewings v join public.properties p on p.id = v.property_id
            where v.status in ('confirmed', 'approved') and coalesce(v.proposed_at, v.requested_at) between now() and now() + interval '24 hours'
              and v.updated_at < now() - interval '1 hour' loop
    v_when := to_char(r.at at time zone 'Africa/Nairobi', 'Dy DD Mon, HH12:MI AM');
    insert into public.notifications (user_id, type, title, body, link)
    select distinct x.u, 'viewing_reminder', 'Viewing on ' || v_when, left(x.b, 300), '/dashboard/viewings/' || r.id
      from (values (r.requester_id, r.title), (r.owner_id, r.requester_name || ' is coming to view ' || r.title)) x(u, b)
     where x.u is not null and not exists (select 1 from public.notifications o
             where o.user_id = x.u and o.type = 'viewing_reminder' and o.link = '/dashboard/viewings/' || r.id and o.title = 'Viewing on ' || v_when);
    n := n + 1;
  end loop;
  return n;
end $$;

-- Every morning: what has waited for Foxwood for most of a day, and adverts that end soon. Silent when there is nothing.
create or replace function public.remind_waiting_work() returns integer
language plpgsql security definer set search_path to 'public' as $$
declare v_old timestamptz := now() - interval '20 hours'; v_parts text; n integer;
begin
  select string_agg(c || ' ' || case when c = 1 then one else many end, ', ' order by ord), coalesce(sum(c), 0) into v_parts, n from (
    select 1 ord, count(*) c, 'payment' one, 'payments' many from public.mpesa_transactions where status = 'pending' and claimed_code is not null and claimed_at < v_old
    union all select 2, count(*), 'listing', 'listings' from public.properties where status = 'pending' and updated_at < v_old
    union all select 3, count(*), 'ID check', 'ID checks' from public.kyc_submissions where status = 'pending' and created_at < v_old
    union all select 4, count(*), 'listing check', 'listing checks' from public.verification_requests where status = 'pending' and created_at < v_old
    union all select 5, count(*), 'agent to verify', 'agents to verify' from public.profiles where agent_verification_status = 'pending' and agent_verification_requested_at < v_old
    union all select 6, count(*), 'company request', 'company requests' from public.company_claims where status = 'pending' and created_at < v_old
    union all select 7, count(*), 'blog post', 'blog posts' from public.blog_posts where status = 'pending_review' and updated_at < v_old
    union all select 8, count(*), 'comment', 'comments' from public.blog_comments where status = 'pending' and created_at < v_old
    union all select 9, count(*), 'review', 'reviews' from public.reviews where status = 'pending' and created_at < v_old
    union all select 10, count(*), 'help request', 'help requests' from public.support_tickets where status = 'open' and created_at < v_old
    union all select 11, count(*), 'report', 'reports' from public.property_reports where status = 'open' and created_at < v_old
    union all select 12, count(*), 'advert', 'adverts' from public.ad_campaigns where status = 'pending_review' and updated_at < v_old
    union all select 13, count(*), 'property check', 'property checks' from public.due_diligence_requests where status = 'new' and created_at < v_old
    union all select 14, count(*), 'appeal', 'appeals' from public.agent_appeals where status = 'pending' and created_at < v_old
    union all select 15, count(*), 'account deletion', 'account deletions' from public.account_deletion_requests where status = 'pending' and created_at < v_old
    union all select 16, count(*), 'email that did not send', 'emails that did not send' from public.email_outbox where sent_at is null and created_at < now() - interval '1 hour'
  ) w where c > 0;
  if n > 0 then
    perform public.tell_admins('waiting_work', 'Still waiting for you: ' || n || case when n = 1 then ' item' else ' items' end, v_parts, '/admin');
  end if;

  insert into public.notifications (user_id, type, title, body, link)
  select a.owner_id, 'ad_ending', 'Your advert ends soon', a.title || ' ends on ' || to_char(a.expires_at at time zone 'Africa/Nairobi', 'DD Mon'), '/dashboard/my-ads'
    from public.ad_campaigns a where a.status = 'active' and a.owner_id is not null and a.expires_at between now() + interval '1 day' and now() + interval '2 days';
  return n;
end $$;
revoke all on function public.notify_people(), public.remind_follow_ups(), public.remind_viewings(), public.remind_waiting_work() from public, anon, authenticated;

create trigger trg_notify_people after insert or update of email_confirmed_at on auth.users for each row execute function public.notify_people();
create trigger trg_notify_people after insert on public.user_roles for each row execute function public.notify_people();
create trigger trg_notify_people after update of agent_verification_status on public.profiles for each row execute function public.notify_people();
create trigger trg_notify_people after insert on public.blog_newsletter_subscribers for each row execute function public.notify_people();
create trigger trg_notify_people after insert or update of status on public.reviews for each row execute function public.notify_people();
create trigger trg_notify_people after insert on public.viewing_feedback for each row execute function public.notify_people();
create trigger trg_notify_people after insert or update of assigned_to on public.leads for each row execute function public.notify_people();
create trigger trg_notify_people after update of status on public.due_diligence_requests for each row execute function public.notify_people();

create trigger trg_notify_people after update of status on public.rental_applications for each row execute function public.notify_people();
create trigger trg_notify_people after update of status on public.property_reports for each row execute function public.notify_people();
create trigger trg_notify_people after update of status on public.ad_campaigns for each row execute function public.notify_people();
create trigger trg_notify_people after insert or update of status, price on public.properties for each row execute function public.notify_people();

select cron.schedule('viewing-reminders', '3,33 * * * *', $c$select public.remind_viewings();$c$);
select cron.schedule('waiting-work-reminder', '20 5 * * *', $c$select public.remind_waiting_work();$c$);
select cron.schedule('follow-up-reminders', '*/10 * * * *', $c$select public.remind_follow_ups();$c$);
