-- The public "Agent performance" box counted things that were not true yet:
--  * viewing requests counted as answered the moment they arrived;
--  * reviews counted before Foxwood approved them;
--  * a deal could be a lead the agent typed in and marked as won.
create or replace function public.agent_performance(_agent_id uuid) returns jsonb
language sql stable security definer set search_path to 'public' as $function$
  with mine as (
    select l.id, l.status::text as status, l.created_at,
           case when v.id is not null then v.status <> 'pending' or v.first_response_at is not null else l.status <> 'new' end as answered,
           -- Came from another person through the website, not typed in by the agent.
           (v.id is not null and v.requester_id is distinct from _agent_id)
             or (i.id is not null and i.sender_user_id is distinct from _agent_id) as from_customer
      from public.leads l
      left join public.viewings v on v.id = l.viewing_id
      left join public.inquiries i on i.id = l.inquiry_id
     where l.owner_id = _agent_id
  ), approved as (
    select rating from public.reviews where target_type = 'agent' and target_id = _agent_id and status = 'approved' and user_id is distinct from _agent_id
  )
  select jsonb_build_object(
    'active_listings', (select count(*) from public.properties where owner_id = _agent_id and status = 'published'),
    'total_listings', (select count(*) from public.properties where owner_id = _agent_id),
    'completed_transactions', (select count(*) from mine where status = 'won' and from_customer),
    'total_leads', (select count(*) from mine where from_customer),
    'responded_leads', (select count(*) from mine where from_customer and answered),
    'avg_response_hours', (
      select round(avg(extract(epoch from (a.first_at - m.created_at)) / 3600.0)::numeric, 1)
        from mine m
        join (select lead_id, min(created_at) as first_at from public.lead_activities
               where type in ('note','call','email','whatsapp','status_change') group by lead_id) a on a.lead_id = m.id
       where m.from_customer and a.first_at > m.created_at
    ),
    'rating', (select round(avg(rating)::numeric, 1) from approved),
    'reviews_count', (select count(*) from approved),
    'verified', (select coalesce(verified, false) from public.profiles where id = _agent_id),
    'member_since', (select created_at from public.profiles where id = _agent_id)
  );
$function$;
