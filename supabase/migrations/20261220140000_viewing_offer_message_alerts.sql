-- Email alerts for viewing requests, offers and messages, and one copy of each viewing trigger.
DROP TRIGGER IF EXISTS trg_viewing_notify ON public.viewings;
DROP TRIGGER IF EXISTS trg_viewing_to_lead ON public.viewings;
DROP TRIGGER IF EXISTS trg_viewings_updated ON public.viewings;

ALTER TABLE public.email_outbox DROP CONSTRAINT email_outbox_kind_check;
ALTER TABLE public.email_outbox ADD CONSTRAINT email_outbox_kind_check
  CHECK (kind IN ('enquiry','viewing','offer','message','chat','test'));

-- What an alert says about a property.
CREATE FUNCTION public.alert_property(_id text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT jsonb_build_object(
    'property', title,
    'location', nullif(concat_ws(', ', CASE WHEN lower(a) IS DISTINCT FROM lower(t) THEN a END, t, county), ''),
    'price', 'KSh ' || to_char(price, 'FM999,999,999,999') || coalesce(price_suffix, ''),
    'size', nullif(btrim(size), ''), 'type', concat_ws(' · ', property_type, category),
    'reference', 'FOX-' || upper(left(replace(id::text, '-', ''), 8)),
    'path', '/properties/' || coalesce(slug, id::text))
  FROM (SELECT *, CASE WHEN area = lower(area) THEN initcap(nullif(btrim(area), '')) ELSE btrim(area) END AS a,
                  CASE WHEN town = lower(town) THEN initcap(nullif(btrim(town), '')) ELSE btrim(town) END AS t
          FROM public.properties WHERE id::text = _id) p;
$$;
REVOKE ALL ON FUNCTION public.alert_property(text) FROM PUBLIC, anon, authenticated;

DROP FUNCTION public.queue_alert(text, uuid, text, text, text, jsonb);
-- Tells the owner (if any) and, unless it is a private message, every admin. Viewings, offers and
-- messages already put a bell alert on the owner's dashboard elsewhere, so only admins get one here.
CREATE FUNCTION public.queue_alert(_kind text, _owner uuid, _reply_to text, _title text, _body text, _payload jsonb,
                                   _link text DEFAULT '/dashboard/inquiries', _admins boolean DEFAULT true)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE v_admins uuid[] := '{}';
BEGIN
  IF _admins THEN SELECT coalesce(array_agg(user_id), '{}') INTO v_admins FROM public.user_roles WHERE role = 'admin'; END IF;

  INSERT INTO public.notifications (user_id, type, title, body, link)
  SELECT DISTINCT u, _kind, _title, left(_body, 300), _link
    FROM unnest(v_admins || CASE WHEN _owner IS NULL THEN '{}'::uuid[] ELSE ARRAY[_owner] END) u
   WHERE _kind IN ('enquiry','chat') OR u IS DISTINCT FROM _owner;

  -- The enquiry form is open to everyone: stop emails (never the enquiry itself) if somebody floods it.
  IF (SELECT count(*) FROM public.email_outbox WHERE created_at > now() - interval '1 hour') >= 40
     OR (_reply_to IS NOT NULL AND (SELECT count(DISTINCT payload->>'ref') FROM public.email_outbox
          WHERE lower(reply_to) = lower(_reply_to) AND created_at > now() - interval '1 hour') >= 5) THEN
    RETURN;
  END IF;

  INSERT INTO public.email_outbox (kind, recipient, reply_to, payload)
  SELECT DISTINCT _kind, lower(a.email), _reply_to, _payload || jsonb_build_object('open', _link)
    FROM auth.users a
   WHERE a.email IS NOT NULL AND a.email_confirmed_at IS NOT NULL
     AND (a.id = _owner OR a.id = ANY (v_admins));

  PERFORM net.http_post(url := 'https://gtmcxqdasrntpwxiamis.supabase.co/functions/v1/send-alerts', body := '{}'::jsonb);
END;
$$;
REVOKE ALL ON FUNCTION public.queue_alert(text, uuid, text, text, text, jsonb, text, boolean) FROM PUBLIC, anon, authenticated;

-- One function for every kind of customer contact. An alert problem must never lose the contact itself.
CREATE FUNCTION public.alert_customer_contact() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE d jsonb; v_where text; v_owner uuid; v_buyer uuid; v_prop uuid; v_name text; v_email text;
BEGIN
  BEGIN
    IF TG_TABLE_NAME = 'inquiries' THEN
      d := coalesce(public.alert_property(NEW.property_key), '{"property":"Property"}');
      v_where := concat_ws(' in ', d->>'property', d->>'location') || coalesce(' (' || (d->>'reference') || ')', '');
      PERFORM public.queue_alert('enquiry', NEW.owner_id, NEW.email,
        'New enquiry from ' || left(NEW.name, 80), v_where || ': ' || NEW.message,
        d || jsonb_build_object('ref', NEW.id, 'name', NEW.name, 'phone', NEW.phone, 'email', NEW.email,
          'preferred_date', to_char(NEW.preferred_date, 'DD Mon YYYY'), 'message', NEW.message));

    ELSIF TG_TABLE_NAME = 'viewings' THEN
      d := coalesce(public.alert_property(NEW.property_id::text), '{"property":"Property"}');
      v_where := concat_ws(' in ', d->>'property', d->>'location') || coalesce(' (' || (d->>'reference') || ')', '');
      SELECT owner_id INTO v_owner FROM public.properties WHERE id = NEW.property_id;
      PERFORM public.queue_alert('viewing', v_owner, NEW.requester_email,
        'Viewing request from ' || left(NEW.requester_name, 80), v_where,
        d || jsonb_build_object('ref', NEW.id, 'name', NEW.requester_name, 'phone', NEW.requester_phone, 'email', NEW.requester_email,
          'viewing_time', to_char(NEW.requested_at AT TIME ZONE 'Africa/Nairobi', 'Dy DD Mon YYYY, HH12:MI AM'),
          'viewing_type', initcap(replace(NEW.viewing_type, '_', ' ')), 'visitors', NEW.visitor_count::text, 'message', NEW.notes),
        '/dashboard/viewings/' || NEW.id);

    ELSIF TG_TABLE_NAME = 'offers' THEN
      d := coalesce(public.alert_property(NEW.property_id::text), '{"property":"Property"}');
      v_where := concat_ws(' in ', d->>'property', d->>'location') || coalesce(' (' || (d->>'reference') || ')', '');
      SELECT owner_id INTO v_owner FROM public.properties WHERE id = NEW.property_id;
      PERFORM public.queue_alert('offer', v_owner, NEW.buyer_email,
        'New offer from ' || left(coalesce(NEW.buyer_name, 'a buyer'), 80), v_where,
        d || jsonb_build_object('ref', NEW.id, 'name', NEW.buyer_name, 'phone', NEW.buyer_phone, 'email', NEW.buyer_email,
          'offer', replace(coalesce(NEW.currency, 'KSh'), 'KES', 'KSh') || ' ' || to_char(NEW.amount, 'FM999,999,999,999'), 'message', NEW.message),
        '/dashboard/offers/' || NEW.id);

    ELSIF TG_TABLE_NAME = 'conversation_messages' THEN
      -- A customer writing to an agent: one email per conversation every 30 minutes, to the agent only.
      SELECT agent_id, buyer_id, property_id INTO v_owner, v_buyer, v_prop FROM public.conversations WHERE id = NEW.conversation_id;
      IF NEW.sender_id IS DISTINCT FROM v_buyer OR v_owner IS NULL
         OR EXISTS (SELECT 1 FROM public.conversation_messages m WHERE m.conversation_id = NEW.conversation_id AND m.id <> NEW.id
                      AND m.sender_id = v_buyer AND m.created_at > now() - interval '30 minutes') THEN
        RETURN NEW;
      END IF;
      SELECT nullif(full_name, '') INTO v_name FROM public.profiles WHERE id = v_buyer;
      v_name := coalesce(v_name, 'A customer');
      PERFORM public.queue_alert('message', v_owner, NULL, 'New message from ' || left(v_name, 80), NEW.body,
        coalesce(public.alert_property(v_prop::text), '{"property":"Your listing"}')
          || jsonb_build_object('ref', NEW.conversation_id, 'name', v_name, 'message', coalesce(left(NEW.body, 1000), 'They sent you an attachment.')),
        '/dashboard/messages/' || NEW.conversation_id, false);

    ELSIF TG_TABLE_NAME = 'chat_messages' THEN
      SELECT user_id INTO v_buyer FROM public.chat_sessions WHERE id = NEW.session_id;
      IF NEW.sender_id IS DISTINCT FROM v_buyer
         OR EXISTS (SELECT 1 FROM public.chat_messages m WHERE m.session_id = NEW.session_id AND m.id <> NEW.id
                      AND m.sender_id = v_buyer AND m.created_at > now() - interval '30 minutes') THEN
        RETURN NEW;
      END IF;
      SELECT nullif(full_name, '') INTO v_name FROM public.profiles WHERE id = v_buyer;
      SELECT email INTO v_email FROM auth.users WHERE id = v_buyer;
      v_name := coalesce(v_name, v_email, 'A visitor');
      PERFORM public.queue_alert('chat', NULL, NULL, 'Live chat message from ' || left(v_name, 80), NEW.body,
        jsonb_build_object('ref', NEW.session_id, 'name', v_name, 'email', v_email, 'message', left(NEW.body, 1000)), '/admin/support');
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING '% alert failed: %', TG_TABLE_NAME, SQLERRM;
  END;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.alert_customer_contact() FROM PUBLIC, anon, authenticated;

DROP TRIGGER trg_inquiry_alert ON public.inquiries;
DROP TRIGGER trg_chat_alert ON public.chat_messages;
DROP FUNCTION public.alert_new_inquiry();
DROP FUNCTION public.alert_new_chat();
CREATE TRIGGER trg_contact_alert AFTER INSERT ON public.inquiries FOR EACH ROW EXECUTE FUNCTION public.alert_customer_contact();
CREATE TRIGGER trg_contact_alert AFTER INSERT ON public.viewings FOR EACH ROW EXECUTE FUNCTION public.alert_customer_contact();
CREATE TRIGGER trg_contact_alert AFTER INSERT ON public.offers FOR EACH ROW EXECUTE FUNCTION public.alert_customer_contact();
CREATE TRIGGER trg_contact_alert AFTER INSERT ON public.conversation_messages FOR EACH ROW EXECUTE FUNCTION public.alert_customer_contact();
CREATE TRIGGER trg_contact_alert AFTER INSERT ON public.chat_messages FOR EACH ROW EXECUTE FUNCTION public.alert_customer_contact();
