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
revoke all on function public.notify_people(), public.remind_follow_ups() from public, anon, authenticated;

create trigger trg_notify_people after insert or update of email_confirmed_at on auth.users for each row execute function public.notify_people();
create trigger trg_notify_people after insert on public.user_roles for each row execute function public.notify_people();
create trigger trg_notify_people after update of agent_verification_status on public.profiles for each row execute function public.notify_people();
create trigger trg_notify_people after insert on public.blog_newsletter_subscribers for each row execute function public.notify_people();
create trigger trg_notify_people after insert or update of status on public.reviews for each row execute function public.notify_people();
create trigger trg_notify_people after insert on public.viewing_feedback for each row execute function public.notify_people();
create trigger trg_notify_people after insert or update of assigned_to on public.leads for each row execute function public.notify_people();
create trigger trg_notify_people after update of status on public.due_diligence_requests for each row execute function public.notify_people();

select cron.schedule('follow-up-reminders', '*/10 * * * *', $c$select public.remind_follow_ups();$c$);
