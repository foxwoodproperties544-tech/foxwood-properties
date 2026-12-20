-- Alerts for new enquiries and live chat messages: a bell notification at once, and an email through
-- the send-alerts function. Rows wait here until sent, so nothing is lost if email is down.
CREATE EXTENSION IF NOT EXISTS pg_net;

CREATE TABLE public.email_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('enquiry','chat','test')),
  recipient text NOT NULL,
  reply_to text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  attempts int NOT NULL DEFAULT 0,
  last_attempt_at timestamptz,
  last_error text,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX email_outbox_waiting_idx ON public.email_outbox (created_at) WHERE sent_at IS NULL;
ALTER TABLE public.email_outbox ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.email_outbox FROM anon, authenticated;
GRANT ALL ON public.email_outbox TO service_role;
CREATE POLICY "admins read email outbox" ON public.email_outbox FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
GRANT SELECT ON public.email_outbox TO authenticated;

CREATE FUNCTION public.claim_email_outbox(_limit int DEFAULT 10)
RETURNS SETOF public.email_outbox
LANGUAGE sql SECURITY DEFINER SET search_path TO 'public'
AS $$
  UPDATE public.email_outbox o
     SET attempts = attempts + 1, last_attempt_at = now()
   WHERE o.id IN (
     SELECT id FROM public.email_outbox
      WHERE sent_at IS NULL AND attempts < 8
        AND (last_attempt_at IS NULL OR last_attempt_at < now() - interval '4 minutes')
      ORDER BY created_at LIMIT least(_limit, 20)
      FOR UPDATE SKIP LOCKED)
  RETURNING o.*;
$$;
REVOKE ALL ON FUNCTION public.claim_email_outbox(int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_email_outbox(int) TO service_role;

-- Tells one set of people: the given owner (if any) plus every admin, once each.
CREATE FUNCTION public.queue_alert(_kind text, _owner uuid, _reply_to text, _title text, _body text, _payload jsonb)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  INSERT INTO public.notifications (user_id, type, title, body, link)
  SELECT u, _kind, _title, left(_body, 300), CASE WHEN _kind = 'chat' THEN '/admin/support' ELSE '/dashboard/inquiries' END
    FROM (SELECT _owner AS u WHERE _owner IS NOT NULL
          UNION SELECT user_id FROM public.user_roles WHERE role = 'admin') t;

  -- The enquiry form is open to everyone: stop emails (never the enquiry itself) if somebody floods it.
  IF (SELECT count(*) FROM public.email_outbox WHERE created_at > now() - interval '1 hour') >= 40
     OR (_reply_to IS NOT NULL AND (SELECT count(DISTINCT payload->>'ref') FROM public.email_outbox
          WHERE lower(reply_to) = lower(_reply_to) AND created_at > now() - interval '1 hour') >= 5) THEN
    RETURN;
  END IF;

  INSERT INTO public.email_outbox (kind, recipient, reply_to, payload)
  SELECT DISTINCT _kind, lower(a.email), _reply_to, _payload
    FROM auth.users a
   WHERE a.email IS NOT NULL AND a.email_confirmed_at IS NOT NULL
     AND (a.id = _owner OR a.id IN (SELECT user_id FROM public.user_roles WHERE role = 'admin'));

  PERFORM net.http_post(url := 'https://gtmcxqdasrntpwxiamis.supabase.co/functions/v1/send-alerts', body := '{}'::jsonb);
END;
$$;
REVOKE ALL ON FUNCTION public.queue_alert(text, uuid, text, text, text, jsonb) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.alert_new_inquiry() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE v_title text;
BEGIN
  BEGIN
    SELECT title INTO v_title FROM public.properties WHERE id::text = NEW.property_key;
    PERFORM public.queue_alert('enquiry', NEW.owner_id, NEW.email,
      'New enquiry from ' || left(NEW.name, 80), coalesce(v_title || ': ', '') || NEW.message,
      jsonb_build_object('ref', NEW.id, 'property', coalesce(v_title, 'Property'), 'name', NEW.name, 'phone', NEW.phone,
        'email', NEW.email, 'preferred_date', to_char(NEW.preferred_date, 'DD Mon YYYY'), 'message', NEW.message));
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'enquiry alert failed: %', SQLERRM; -- an alert problem must never lose the enquiry
  END;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.alert_new_inquiry() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_inquiry_alert AFTER INSERT ON public.inquiries
FOR EACH ROW EXECUTE FUNCTION public.alert_new_inquiry();

-- Live chat: one alert per conversation every 30 minutes, not one per message.
CREATE FUNCTION public.alert_new_chat() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE v_user uuid; v_name text; v_email text;
BEGIN
  BEGIN
    SELECT user_id INTO v_user FROM public.chat_sessions WHERE id = NEW.session_id;
    IF NEW.sender_id IS DISTINCT FROM v_user
       OR EXISTS (SELECT 1 FROM public.chat_messages m WHERE m.session_id = NEW.session_id AND m.id <> NEW.id
                    AND m.sender_id = v_user AND m.created_at > now() - interval '30 minutes') THEN
      RETURN NEW;
    END IF;
    SELECT nullif(full_name, '') INTO v_name FROM public.profiles WHERE id = v_user;
    SELECT email INTO v_email FROM auth.users WHERE id = v_user;
    v_name := coalesce(v_name, v_email, 'A visitor');
    PERFORM public.queue_alert('chat', NULL, NULL, 'Live chat message from ' || left(v_name, 80), NEW.body,
      jsonb_build_object('ref', NEW.session_id, 'name', v_name, 'email', v_email, 'message', left(NEW.body, 1000)));
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'chat alert failed: %', SQLERRM;
  END;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.alert_new_chat() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_chat_alert AFTER INSERT ON public.chat_messages
FOR EACH ROW EXECUTE FUNCTION public.alert_new_chat();

-- Retry anything still waiting, and clear customers' details from sent emails after 30 days.
SELECT cron.schedule('send-alerts-retry', '*/5 * * * *', $c$
  SELECT net.http_post(url := 'https://gtmcxqdasrntpwxiamis.supabase.co/functions/v1/send-alerts', body := '{}'::jsonb)
   WHERE EXISTS (SELECT 1 FROM public.email_outbox WHERE sent_at IS NULL AND attempts < 8);
$c$);
SELECT cron.schedule('email-outbox-cleanup', '40 1 * * *', $c$DELETE FROM public.email_outbox WHERE created_at < now() - interval '30 days';$c$);
