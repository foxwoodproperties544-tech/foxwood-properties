-- Both sides of a viewing, offer or conversation hear about the other's answer, by bell and by email.
-- Emails only ever go to the confirmed address of an account, never to one typed into a form.
ALTER TABLE public.email_outbox DROP CONSTRAINT email_outbox_kind_check;
ALTER TABLE public.email_outbox ADD CONSTRAINT email_outbox_kind_check
  CHECK (kind IN ('enquiry','viewing','viewing_update','offer','offer_update','message','chat','test'));

-- Email one person about a change. At most 6 an hour about the same thing.
CREATE FUNCTION public.email_party(_kind text, _to uuid, _ref uuid, _link text, _payload jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF (SELECT count(*) FROM public.email_outbox o JOIN auth.users a ON a.id = _to AND lower(a.email) = o.recipient
       WHERE o.payload->>'ref' = _ref::text AND o.created_at > now() - interval '1 hour') >= 6 THEN
    RETURN;
  END IF;
  INSERT INTO public.email_outbox (kind, recipient, payload)
  SELECT _kind, lower(email), jsonb_strip_nulls(_payload) || jsonb_build_object('ref', _ref, 'open', _link)
    FROM auth.users WHERE id = _to AND email IS NOT NULL AND email_confirmed_at IS NOT NULL;
  IF FOUND THEN
    PERFORM net.http_post(url := 'https://gtmcxqdasrntpwxiamis.supabase.co/functions/v1/send-alerts', body := '{}'::jsonb);
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.email_party(text, uuid, uuid, text, jsonb) FROM PUBLIC, anon, authenticated;

-- The agent's name and phone as already shown on the listing.
CREATE FUNCTION public.alert_agent(_property uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT jsonb_build_object('agent', concat_ws(', ', nullif(f.full_name, ''), nullif(f.company_name, '')),
                            'agent_phone', coalesce(nullif(p.contact_phone, ''), nullif(f.phone, '')))
    FROM public.properties p JOIN public.profiles f ON f.id = p.owner_id WHERE p.id = _property;
$$;
REVOKE ALL ON FUNCTION public.alert_agent(uuid) FROM PUBLIC, anon, authenticated;

-- Viewings: the one place that writes viewing alerts.
CREATE OR REPLACE FUNCTION public.notify_viewing_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_owner uuid; v_prop jsonb; v_where text; v_link text := '/dashboard/viewings/' || NEW.id;
  v_by_customer boolean; v_to uuid; v_head text; v_when text; v_old text;
BEGIN
  BEGIN
    SELECT owner_id INTO v_owner FROM public.properties WHERE id = NEW.property_id;
    v_prop := coalesce(public.alert_property(NEW.property_id::text), '{"property":"a listing"}');
    v_where := concat_ws(' in ', v_prop->>'property', v_prop->>'location');
    v_when := to_char(coalesce(NEW.proposed_at, NEW.requested_at) AT TIME ZONE 'Africa/Nairobi', 'Dy DD Mon YYYY, HH12:MI AM');

    IF TG_OP = 'INSERT' THEN
      INSERT INTO public.notifications (user_id, type, title, body, link)
      SELECT u, t, h, b, v_link FROM (VALUES
        (v_owner, 'viewing_new', 'New viewing request', coalesce(NEW.requester_name, 'Someone') || ' wants to view ' || v_where || ' on ' || v_when),
        (NEW.requester_id, 'viewing_submitted', 'Viewing request sent', v_where || ' on ' || v_when || '. We will tell you when the agent answers.')) x(u, t, h, b)
       WHERE u IS NOT NULL;
      RETURN NEW;
    END IF;

    IF NEW.status IS NOT DISTINCT FROM OLD.status AND NEW.proposed_at IS NOT DISTINCT FROM OLD.proposed_at THEN RETURN NEW; END IF;
    v_by_customer := NEW.requester_id IS NOT NULL AND auth.uid() = NEW.requester_id;
    v_to := CASE WHEN v_by_customer THEN v_owner ELSE NEW.requester_id END;
    v_head := CASE
      WHEN v_by_customer THEN CASE NEW.status
        WHEN 'confirmed' THEN 'The customer accepted the new viewing time'
        WHEN 'rescheduled' THEN 'The customer asked for a different viewing time'
        WHEN 'cancelled' THEN 'The customer cancelled the viewing' END
      ELSE CASE NEW.status
        WHEN 'confirmed' THEN 'Your viewing is confirmed' WHEN 'approved' THEN 'Your viewing is confirmed'
        WHEN 'rescheduled' THEN 'The agent suggested a different viewing time'
        WHEN 'declined' THEN 'Your viewing request was declined' WHEN 'cancelled' THEN 'Your viewing was cancelled'
        WHEN 'completed' THEN 'How was your viewing?' WHEN 'no_show' THEN 'You were marked as not attending' END
      END;
    IF v_to IS NULL OR v_head IS NULL THEN RETURN NEW; END IF;

    INSERT INTO public.notifications (user_id, type, title, body, link)
    VALUES (v_to, 'viewing_' || NEW.status, v_head, v_where || ', ' || v_when || coalesce('. ' || nullif(NEW.cancel_reason, ''), ''), v_link);

    IF NEW.status NOT IN ('completed', 'no_show') THEN
      v_old := to_char(OLD.requested_at AT TIME ZONE 'Africa/Nairobi', 'Dy DD Mon YYYY, HH12:MI AM');
      PERFORM public.email_party('viewing_update', v_to, NEW.id, v_link, v_prop || jsonb_build_object(
          'heading', v_head, 'viewing_time', v_when, 'old_time', CASE WHEN v_old <> v_when THEN v_old END,
          'place', CASE WHEN NEW.status IN ('confirmed','approved') THEN coalesce(nullif(NEW.virtual_link, ''), nullif(NEW.meeting_location, '')) END,
          'message', CASE WHEN NEW.status IN ('declined','cancelled') THEN NEW.cancel_reason
                          WHEN NEW.agent_notes IS DISTINCT FROM OLD.agent_notes THEN NEW.agent_notes END)
        || CASE WHEN v_by_customer THEN jsonb_build_object('name', NEW.requester_name, 'phone', NEW.requester_phone, 'email', NEW.requester_email)
                ELSE coalesce(public.alert_agent(NEW.property_id), '{}') END);
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'viewing alert failed: %', SQLERRM; -- never block the booking itself
  END;
  RETURN NEW;
END;
$$;

-- Offers: emails only, the bell alert comes from the offer screens.
CREATE FUNCTION public.email_offer_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE o public.offers; v_actor uuid; v_to uuid; v_by_buyer boolean; v_head text; v_note text;
BEGIN
  BEGIN
    IF TG_TABLE_NAME = 'offers' THEN
      o := NEW; v_actor := auth.uid();
      IF v_actor IS NULL OR (NEW.status IS NOT DISTINCT FROM OLD.status AND NEW.current_amount IS NOT DISTINCT FROM OLD.current_amount) THEN RETURN NEW; END IF;
      v_by_buyer := v_actor = o.buyer_id;
      v_head := CASE NEW.status
        WHEN 'accepted' THEN CASE WHEN v_by_buyer THEN 'The buyer accepted your price' ELSE 'Your offer was accepted' END
        WHEN 'rejected' THEN 'Your offer was not accepted'
        WHEN 'counter_offered' THEN CASE WHEN v_by_buyer THEN 'The buyer sent a new price' ELSE 'The seller sent a new price' END
        WHEN 'withdrawn' THEN 'The buyer withdrew their offer' END;
    ELSE
      SELECT * INTO o FROM public.offers WHERE id = NEW.offer_id;
      IF TG_TABLE_NAME = 'offer_events' THEN
        IF NEW.type <> 'info_request' THEN RETURN NEW; END IF;
        v_actor := NEW.actor_id; v_note := NEW.body;
        v_head := CASE WHEN v_actor = o.buyer_id THEN 'The buyer asked for more information' ELSE 'The seller asked for more information about your offer' END;
      ELSE
        v_actor := NEW.sender_id; v_note := coalesce(NEW.body, 'They sent an attachment.');
        IF EXISTS (SELECT 1 FROM public.offer_messages m WHERE m.offer_id = NEW.offer_id AND m.id <> NEW.id
                    AND m.sender_id = NEW.sender_id AND m.created_at > now() - interval '30 minutes') THEN RETURN NEW; END IF;
        v_head := 'New message about the offer';
      END IF;
      v_by_buyer := v_actor = o.buyer_id;
    END IF;
    IF v_head IS NULL THEN RETURN NEW; END IF;
    v_to := CASE WHEN v_by_buyer THEN o.owner_id ELSE o.buyer_id END;
    IF v_to IS NULL THEN RETURN NEW; END IF;
    PERFORM public.email_party('offer_update', v_to, o.id, '/dashboard/offers/' || o.id,
      coalesce(public.alert_property(o.property_id::text), '{"property":"a listing"}') || jsonb_build_object(
        'heading', v_head, 'message', left(v_note, 1000),
        'offer', replace(coalesce(o.currency, 'KSh'), 'KES', 'KSh') || ' ' || to_char(coalesce(o.current_amount, o.amount), 'FM999,999,999,999'))
      || CASE WHEN v_by_buyer THEN jsonb_build_object('name', o.buyer_name, 'phone', o.buyer_phone, 'email', o.buyer_email)
              ELSE coalesce(public.alert_agent(o.property_id), '{}') END);
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'offer alert failed: %', SQLERRM;
  END;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.email_offer_change() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_offer_email AFTER UPDATE ON public.offers FOR EACH ROW EXECUTE FUNCTION public.email_offer_change();
CREATE TRIGGER trg_offer_email AFTER INSERT ON public.offer_events FOR EACH ROW EXECUTE FUNCTION public.email_offer_change();
CREATE TRIGGER trg_offer_email AFTER INSERT ON public.offer_messages FOR EACH ROW EXECUTE FUNCTION public.email_offer_change();

-- Messages on a property: the agent's reply now reaches the customer too.
CREATE FUNCTION public.email_message_reply() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE c public.conversations;
BEGIN
  BEGIN
    SELECT * INTO c FROM public.conversations WHERE id = NEW.conversation_id;
    IF NEW.sender_id = c.buyer_id
       OR EXISTS (SELECT 1 FROM public.conversation_messages m WHERE m.conversation_id = NEW.conversation_id AND m.id <> NEW.id
                   AND m.sender_id = NEW.sender_id AND m.created_at > now() - interval '30 minutes') THEN RETURN NEW; END IF;
    PERFORM public.email_party('message', c.buyer_id, c.id, '/dashboard/messages/' || c.id,
      coalesce(public.alert_property(c.property_id::text), '{"property":"a listing"}')
      || jsonb_build_object('heading', 'The agent replied to your message', 'message', coalesce(left(NEW.body, 1000), 'They sent you an attachment.'))
      || coalesce(public.alert_agent(c.property_id), '{}'));
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'message alert failed: %', SQLERRM;
  END;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.email_message_reply() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_message_reply_email AFTER INSERT ON public.conversation_messages FOR EACH ROW EXECUTE FUNCTION public.email_message_reply();
