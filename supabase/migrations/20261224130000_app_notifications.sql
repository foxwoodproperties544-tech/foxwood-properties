-- Phone and laptop notifications for the Foxwood app.
-- Every row added to public.notifications is also sent to the devices of that person.

-- The key pair that proves a notification comes from Foxwood. Made by the send-push function itself on its first run.
create table public.push_keys (
  id int primary key default 1 check (id = 1),
  public_key text not null,
  private_key text not null,
  created_at timestamptz not null default now()
);
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  device text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);
create table public.push_outbox (
  id bigint generated always as identity primary key,
  notification_id uuid not null references public.notifications(id) on delete cascade,
  subscription_id uuid not null references public.push_subscriptions(id) on delete cascade,
  attempts int not null default 0,
  next_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (notification_id, subscription_id)
);
create index push_outbox_subscription_idx on public.push_outbox (subscription_id);
create index push_outbox_next_idx on public.push_outbox (next_at);
alter table public.push_keys enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.push_outbox enable row level security;
revoke all on public.push_keys, public.push_subscriptions, public.push_outbox from anon, authenticated;

create function public.push_public_key() returns text
language sql stable security definer set search_path to 'public' as $$ select public_key from public.push_keys where id = 1 $$;

-- Saves this device for the person who is signed in. A shared device follows whoever signed in last.
create function public.save_push_subscription(_endpoint text, _p256dh text, _auth text, _device text) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null then raise exception 'Please sign in first.'; end if;
  -- Only the notification services of real browsers, so this can never be used to call other addresses.
  if _endpoint !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)/' or length(_endpoint) > 1000
     or _p256dh !~ '^[A-Za-z0-9_-]{80,100}$' or _auth !~ '^[A-Za-z0-9_-]{16,40}$' then
    raise exception 'This browser is not supported.';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, device)
  values (auth.uid(), _endpoint, _p256dh, _auth, left(_device, 80))
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, device = excluded.device, last_seen_at = now();
  delete from public.push_subscriptions where user_id = auth.uid() and id not in
    (select id from public.push_subscriptions where user_id = auth.uid() order by last_seen_at desc limit 10);
end $$;

create function public.remove_push_subscription(_endpoint text) returns void
language sql security definer set search_path to 'public' as $$ delete from public.push_subscriptions where endpoint = _endpoint and user_id = auth.uid() $$;

create function public.send_test_notification() returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null then raise exception 'Please sign in first.'; end if;
  if (select count(*) from public.notifications where user_id = auth.uid() and type = 'test' and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'You have sent several tests. Please try again in an hour.';
  end if;
  delete from public.notifications where user_id = auth.uid() and type = 'test' and created_at < now() - interval '1 hour';
  insert into public.notifications (user_id, type, title, body, link)
  values (auth.uid(), 'test', 'Foxwood notifications work', 'You will get alerts like this one on this device.', '/dashboard/account');
end $$;

-- The one place that turns a notification into app notifications. A problem here never stops the activity itself.
create function public.queue_push() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  begin
    insert into public.push_outbox (notification_id, subscription_id)
    select n.id, s.id from new_rows n join public.push_subscriptions s on s.user_id = n.user_id
    on conflict do nothing;
    if found then
      perform net.http_post(url := 'https://gtmcxqdasrntpwxiamis.supabase.co/functions/v1/send-push', body := '{}'::jsonb);
    end if;
  exception when others then raise warning 'push not queued: %', sqlerrm;
  end;
  return null;
end $$;
create trigger trg_queue_push after insert on public.notifications
  referencing new table as new_rows for each statement execute function public.queue_push();

create function public.claim_push_outbox(_limit int default 100)
returns table (id bigint, subscription_id uuid, endpoint text, p256dh text, auth text, type text, title text, body text, link text, unread bigint)
language sql security definer set search_path to 'public' as $$
  with due as (
    select o.id from public.push_outbox o where o.next_at <= now() and o.attempts < 4 order by o.id limit least(_limit, 200) for update skip locked
  ), taken as (
    update public.push_outbox o set attempts = o.attempts + 1, next_at = now() + interval '4 minutes' * (o.attempts + 1)
      from due where o.id = due.id returning o.id, o.notification_id, o.subscription_id
  )
  select t.id, s.id, s.endpoint, s.p256dh, s.auth, n.type, n.title, n.body, n.link,
         (select count(*) from public.notifications u where u.user_id = n.user_id and not u.read)
    from taken t join public.notifications n on n.id = t.notification_id join public.push_subscriptions s on s.id = t.subscription_id
$$;

select cron.schedule('send-push-retry', '*/5 * * * *', $c$
  delete from public.push_outbox where created_at < now() - interval '1 day' or attempts >= 4;
  select net.http_post(url := 'https://gtmcxqdasrntpwxiamis.supabase.co/functions/v1/send-push', body := '{}'::jsonb)
   where exists (select 1 from public.push_outbox where next_at <= now());
$c$);

-- Activities that had no notification until now.
create function public.tell_admins(_type text, _title text, _body text, _link text) returns void
language sql security definer set search_path to 'public' as $$
  insert into public.notifications (user_id, type, title, body, link)
  select distinct user_id, _type, _title, left(_body, 300), _link from public.user_roles
   where role = 'admin' and user_id is distinct from auth.uid()
$$;
create function public.tell_user(_user uuid, _type text, _title text, _body text, _link text) returns void
language sql security definer set search_path to 'public' as $$
  insert into public.notifications (user_id, type, title, body, link)
  select _user, _type, _title, left(_body, 300), _link where _user is not null and _user is distinct from auth.uid()
$$;

create function public.notify_activity() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare v_user uuid; v_name text; v_slug text; v_other uuid; v_changed boolean;
begin
  begin
    if tg_table_name = 'properties' then
      v_changed := tg_op = 'INSERT' or new.status is distinct from old.status;
      if v_changed and new.status = 'pending' then
        perform public.tell_admins('listing_pending', 'A listing is waiting for your approval', concat_ws(', ', new.title, nullif(new.town, '')), '/admin');
      elsif v_changed and tg_op = 'UPDATE' and new.status = 'published' then
        perform public.tell_user(new.owner_id, 'listing_live', 'Your listing is live', new.title, '/properties/' || coalesce(new.slug, new.id::text));
      elsif v_changed and tg_op = 'UPDATE' and new.status = 'rejected' then
        perform public.tell_user(new.owner_id, 'listing_rejected', 'Your listing was not approved', new.title || '. Edit it and send it again, or contact Foxwood.', '/dashboard');
      end if;

    elsif tg_table_name = 'kyc_submissions' then
      if tg_op = 'INSERT' then
        perform public.tell_admins('kyc_new', 'Someone sent ID documents to check', new.full_legal_name, '/admin/kyc');
      elsif new.status is distinct from old.status and new.status::text in ('approved', 'rejected') then
        perform public.tell_user(new.user_id, 'kyc_' || new.status::text,
          case when new.status::text = 'approved' then 'Your identity is verified' else 'We could not verify your identity' end,
          case when new.status::text = 'approved' then 'The Verified badge now shows on your profile.' else coalesce(nullif(new.reviewer_notes, ''), 'Please send clearer documents.') end, '/dashboard/kyc');
      end if;

    elsif tg_table_name = 'verification_requests' then
      if tg_op = 'INSERT' then
        select title into v_name from public.properties where id = new.property_id;
        perform public.tell_admins('verification_new', 'A listing needs its documents checked', v_name, '/admin/verifications');
      elsif new.status is distinct from old.status and new.status::text in ('approved', 'rejected') then
        select title into v_name from public.properties where id = new.property_id;
        perform public.tell_user(new.user_id, 'verification_' || new.status::text,
          case when new.status::text = 'approved' then 'Your listing is verified' else 'Your listing was not verified' end,
          concat_ws('. ', v_name, nullif(new.reviewer_notes, '')), '/dashboard');
      end if;

    elsif tg_table_name = 'support_tickets' then
      if tg_op = 'INSERT' then
        perform public.tell_admins('support_new', 'New help request', new.subject, '/admin/support');
      elsif new.admin_response is distinct from old.admin_response or new.status is distinct from old.status then
        perform public.tell_user(new.user_id, 'support_' || new.status,
          case when new.admin_response is distinct from old.admin_response and new.admin_response is not null then 'Foxwood replied to your help request'
               else 'Your help request is ' || replace(new.status, '_', ' ') end, new.subject, '/help-center');
      end if;

    elsif tg_table_name = 'account_deletion_requests' then
      if tg_op = 'INSERT' then
        perform public.tell_admins('deletion_request', 'Someone asked to delete their account', new.reason, '/admin/deletion-requests');
      elsif new.status is distinct from old.status and new.status in ('reviewing', 'rejected') then
        perform public.tell_user(new.user_id, 'deletion_' || new.status, 'Your account deletion request is ' || case new.status when 'reviewing' then 'being reviewed' else 'closed' end,
          new.admin_notes, '/dashboard/account');
      end if;

    elsif tg_table_name = 'due_diligence_requests' then
      perform public.tell_admins('due_diligence', 'New property check request', concat_ws(', ', new.name, replace(new.service, '_', ' '), new.county), '/admin/marketplace');
    elsif tg_table_name = 'property_reports' then
      select title into v_name from public.properties where id = new.property_id;
      perform public.tell_admins('listing_reported', 'Someone reported a listing', concat_ws(': ', v_name, replace(new.reason, '_', ' ')), '/admin/reports');
    elsif tg_table_name = 'property_request_reports' then
      perform public.tell_admins('request_reported', 'Someone reported a property request', replace(new.reason, '_', ' '), '/admin/requests');
    elsif tg_table_name = 'reviews' then
      if new.status = 'pending' then
        perform public.tell_admins('review_new', 'A review is waiting for your check', new.rating || ' of 5' || coalesce(': ' || new.comment, ''), '/admin/reviews');
      end if;
    elsif tg_table_name = 'agent_appeals' then
      perform public.tell_admins('appeal_new', 'Someone appealed a suspension', new.body, '/admin/trust-safety');
    elsif tg_table_name = 'ad_campaigns' then
      if new.status = 'pending_review' and (tg_op = 'INSERT' or new.status is distinct from old.status) then
        perform public.tell_admins('ad_pending', 'An advert is waiting for your approval', new.title, '/admin/ad-campaigns');
      end if;
    elsif tg_table_name = 'property_requests' then
      if new.status::text = 'active' and new.published_at is not null and (tg_op = 'INSERT' or old.published_at is null) then
        perform public.tell_admins('request_new', 'Someone posted a property request', concat_ws(', ', new.title, new.town, new.county), '/admin/requests');
      end if;

    elsif tg_table_name = 'property_request_messages' then
      select r.responder_id, q.user_id, q.slug into v_other, v_user, v_slug
        from public.property_request_responses r join public.property_requests q on q.id = r.request_id where r.id = new.response_id;
      if new.sender_id = v_user then
        perform public.tell_user(v_other, 'request_message', 'New message about a property request', new.body, '/dashboard/request-responses');
      else
        perform public.tell_user(v_user, 'request_message', 'New message about your property request', new.body, '/property-requests/' || v_slug);
      end if;

    elsif tg_table_name = 'chat_messages' then
      select user_id into v_user from public.chat_sessions where id = new.session_id;
      if new.sender_id is distinct from v_user then
        if new.sender_role = 'admin' then
          -- One line per chat in the list, but every message still rings.
          delete from public.notifications where user_id = v_user and type = 'chat_reply' and not read;
          perform public.tell_user(v_user, 'chat_reply', 'Foxwood replied to you', new.body, '/?chat=open');
        end if;
      elsif exists (select 1 from public.chat_messages m where m.session_id = new.session_id and m.id <> new.id
                      and m.sender_id = v_user and m.created_at > now() - interval '30 minutes') then
        -- The first message already alerts the admins by email and app; these are the ones that follow it.
        select coalesce(nullif(p.full_name, ''), u.email, 'A visitor') into v_name from auth.users u left join public.profiles p on p.id = u.id where u.id = v_user;
        v_name := 'Live chat message from ' || left(v_name, 80);
        delete from public.notifications n using public.user_roles r
         where r.role = 'admin' and n.user_id = r.user_id and n.type = 'chat' and n.title = v_name and not n.read;
        perform public.tell_admins('chat', v_name, new.body, '/admin/support');
      end if;
    end if;
  exception when others then raise warning '% notification failed: %', tg_table_name, sqlerrm;
  end;
  return null;
end $$;

create trigger trg_notify_activity after insert or update of status on public.properties for each row execute function public.notify_activity();
create trigger trg_notify_activity after insert or update of status on public.kyc_submissions for each row execute function public.notify_activity();
create trigger trg_notify_activity after insert or update of status on public.verification_requests for each row execute function public.notify_activity();
create trigger trg_notify_activity after insert or update of status, admin_response on public.support_tickets for each row execute function public.notify_activity();
create trigger trg_notify_activity after insert or update of status on public.account_deletion_requests for each row execute function public.notify_activity();
create trigger trg_notify_activity after insert on public.due_diligence_requests for each row execute function public.notify_activity();
create trigger trg_notify_activity after insert on public.property_reports for each row execute function public.notify_activity();
create trigger trg_notify_activity after insert on public.property_request_reports for each row execute function public.notify_activity();
create trigger trg_notify_activity after insert on public.reviews for each row execute function public.notify_activity();
create trigger trg_notify_activity after insert on public.agent_appeals for each row execute function public.notify_activity();
create trigger trg_notify_activity after insert or update of status on public.ad_campaigns for each row execute function public.notify_activity();
create trigger trg_notify_activity after insert or update of status on public.property_requests for each row execute function public.notify_activity();
create trigger trg_notify_activity after insert on public.property_request_messages for each row execute function public.notify_activity();
create trigger trg_notify_activity after insert on public.chat_messages for each row execute function public.notify_activity();

revoke all on function public.push_public_key(), public.save_push_subscription(text, text, text, text), public.remove_push_subscription(text), public.send_test_notification(),
  public.queue_push(), public.claim_push_outbox(int), public.tell_admins(text, text, text, text), public.tell_user(uuid, text, text, text, text), public.notify_activity() from public, anon, authenticated;
grant execute on function public.push_public_key(), public.save_push_subscription(text, text, text, text), public.remove_push_subscription(text), public.send_test_notification() to authenticated;
grant execute on function public.claim_push_outbox(int) to service_role;
