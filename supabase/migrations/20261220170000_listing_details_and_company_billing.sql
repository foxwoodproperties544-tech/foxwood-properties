-- Title deed, access road, water, electricity and similar facts buyers ask about.
ALTER TABLE public.properties ADD COLUMN details jsonb NOT NULL DEFAULT '{}'::jsonb
  CHECK (jsonb_typeof(details) = 'object' AND pg_column_size(details) < 4000);

-- Company pages: the company edits its page only while its monthly payment is running.
ALTER TABLE public.company_pages ADD COLUMN paid_until timestamptz;
ALTER TABLE public.company_pages ADD COLUMN last_reminder text;

CREATE TABLE public.company_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL REFERENCES public.company_pages(slug) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  amount numeric NOT NULL CHECK (amount > 0),
  method text NOT NULL CHECK (method IN ('mpesa','recorded')),
  reference text NOT NULL,
  paid_until timestamptz NOT NULL,
  recorded_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX company_payments_reference ON public.company_payments (upper(reference));
CREATE INDEX company_payments_slug_idx ON public.company_payments (slug, created_at DESC);
ALTER TABLE public.company_payments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.company_payments FROM anon, authenticated;
GRANT SELECT ON public.company_payments TO authenticated;
GRANT ALL ON public.company_payments TO service_role;
CREATE POLICY "own company payments or admin" ON public.company_payments FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

-- Visitors see the page, not whether the company has paid.
REVOKE SELECT ON public.company_pages FROM anon, authenticated;
GRANT SELECT (slug, company, owner_id, about, services, phone, email, website, address, logo_url, photos, created_at, updated_at)
  ON public.company_pages TO anon, authenticated;

CREATE FUNCTION public.company_page_active(_slug text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT auth.uid() IS NOT NULL AND (public.has_role(auth.uid(), 'admin')
    OR EXISTS (SELECT 1 FROM public.company_pages WHERE slug = _slug AND owner_id = auth.uid() AND paid_until > now()));
$$;
REVOKE ALL ON FUNCTION public.company_page_active(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.company_page_active(text) TO authenticated;

DROP POLICY "owner or admin edits company page" ON public.company_pages;
CREATE POLICY "paying owner or admin edits company page" ON public.company_pages FOR UPDATE TO authenticated
  USING (public.company_page_active(slug)) WITH CHECK (public.company_page_active(slug));

CREATE OR REPLACE FUNCTION public.can_edit_company_media(_name text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT public.company_page_active(split_part(_name, '/', 1)); $$;

CREATE OR REPLACE FUNCTION public.guard_company_page() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public'
AS $$
DECLARE v_base text;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    NEW.slug := OLD.slug; NEW.created_at := OLD.created_at;
    IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin') THEN
      NEW.company := OLD.company; NEW.owner_id := OLD.owner_id;
      NEW.paid_until := OLD.paid_until; NEW.last_reminder := OLD.last_reminder;
    END IF;
    -- Time paid for by one account never passes to another.
    IF NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN NEW.paid_until := NULL; NEW.last_reminder := NULL; END IF;
  END IF;
  v_base := 'https://gtmcxqdasrntpwxiamis.supabase.co/storage/v1/object/public/company-media/' || NEW.slug || '/';
  IF NEW.logo_url IS NOT NULL AND NOT starts_with(NEW.logo_url, v_base) THEN RAISE EXCEPTION 'Please upload the logo here instead of linking to it.'; END IF;
  IF EXISTS (SELECT 1 FROM unnest(NEW.photos) p WHERE NOT starts_with(p, v_base)) THEN RAISE EXCEPTION 'Please upload photos here instead of linking to them.'; END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- Adds one month. Called by the website after Safaricom confirms a payment, or by the admin function below.
CREATE FUNCTION public.apply_company_payment(_slug text, _user uuid, _amount numeric, _method text, _reference text, _by uuid DEFAULT NULL)
RETURNS timestamptz
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE v public.company_pages; v_until timestamptz; v_when text;
BEGIN
  SELECT * INTO v FROM public.company_pages WHERE slug = _slug FOR UPDATE;
  IF NOT FOUND OR v.owner_id IS NULL OR v.owner_id <> _user THEN RAISE EXCEPTION 'This company page has no such manager.'; END IF;
  v_until := greatest(now(), coalesce(v.paid_until, now())) + interval '1 month';
  INSERT INTO public.company_payments (slug, user_id, amount, method, reference, paid_until, recorded_by)
  VALUES (_slug, _user, _amount, _method, btrim(_reference), v_until, _by);
  UPDATE public.company_pages SET paid_until = v_until, last_reminder = NULL WHERE slug = _slug;
  v_when := to_char(v_until AT TIME ZONE 'Africa/Nairobi', 'DD Mon YYYY');
  BEGIN
    INSERT INTO public.notifications (user_id, type, title, body, link)
    VALUES (_user, 'company_payment', 'Payment received', v.company || ': you can manage your page until ' || v_when, '/dashboard/company-page');
    PERFORM public.email_party('claim_update', _user, gen_random_uuid(), '/dashboard/company-page', jsonb_build_object(
      'heading', 'Payment received, thank you', 'company', v.company, 'paid', 'KSh ' || to_char(_amount, 'FM999,999,999'),
      'receipt', btrim(_reference), 'until', v_when, 'message', 'You can now change your page. Changes show on Foxwood straight away.'));
  EXCEPTION WHEN OTHERS THEN RAISE WARNING 'payment alert failed: %', SQLERRM;
  END;
  RETURN v_until;
END;
$$;
REVOKE ALL ON FUNCTION public.apply_company_payment(text, uuid, numeric, text, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_company_payment(text, uuid, numeric, text, text, uuid) TO service_role;

-- For payments Foxwood received directly. Needs the receipt code, and each code works once.
CREATE FUNCTION public.record_company_payment(_slug text, _reference text) RETURNS timestamptz
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE v_owner uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  IF char_length(btrim(coalesce(_reference, ''))) NOT BETWEEN 6 AND 40 THEN RAISE EXCEPTION 'Enter the M-Pesa or bank receipt code.'; END IF;
  IF EXISTS (SELECT 1 FROM public.company_payments WHERE upper(reference) = upper(btrim(_reference))) THEN RAISE EXCEPTION 'That receipt code has already been used.'; END IF;
  SELECT owner_id INTO v_owner FROM public.company_pages WHERE slug = _slug;
  IF v_owner IS NULL THEN RAISE EXCEPTION 'Nobody manages this company yet. Approve a claim first.'; END IF;
  RETURN public.apply_company_payment(_slug, v_owner, 3000, 'recorded', _reference, auth.uid());
END;
$$;
REVOKE ALL ON FUNCTION public.record_company_payment(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_company_payment(text, text) TO authenticated;

CREATE FUNCTION public.my_company_pages() RETURNS TABLE (slug text, company text, paid_until timestamptz, active boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT slug, company, paid_until, coalesce(paid_until > now(), false) FROM public.company_pages WHERE owner_id = auth.uid() ORDER BY company; $$;
REVOKE ALL ON FUNCTION public.my_company_pages() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_company_pages() TO authenticated;

CREATE FUNCTION public.admin_company_pages() RETURNS TABLE (slug text, company text, owner_id uuid, owner_name text, owner_email text, paid_until timestamptz, active boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  RETURN QUERY SELECT c.slug, c.company, c.owner_id, f.full_name, a.email::text, c.paid_until, coalesce(c.paid_until > now(), false)
    FROM public.company_pages c LEFT JOIN auth.users a ON a.id = c.owner_id LEFT JOIN public.profiles f ON f.id = c.owner_id
   WHERE c.owner_id IS NOT NULL ORDER BY c.company;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_company_pages() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_company_pages() TO authenticated;

CREATE OR REPLACE FUNCTION public.decide_company_claim(_id uuid, _approve boolean, _note text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE c public.company_claims; v_head text; v_link text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  SELECT * INTO c FROM public.company_claims WHERE id = _id AND status = 'pending' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'This request was already answered.'; END IF;

  IF _approve THEN
    IF EXISTS (SELECT 1 FROM public.company_pages WHERE slug = c.slug AND owner_id IS NOT NULL AND owner_id <> c.user_id) THEN
      RAISE EXCEPTION 'Another account already manages this company. Remove its access first.';
    END IF;
    INSERT INTO public.company_pages (slug, company, owner_id) VALUES (c.slug, c.company, c.user_id)
      ON CONFLICT (slug) DO UPDATE SET owner_id = EXCLUDED.owner_id;
    INSERT INTO public.user_roles (user_id, role) VALUES (c.user_id, 'agent') ON CONFLICT DO NOTHING;
    UPDATE public.profiles SET company_name = c.company WHERE id = c.user_id AND coalesce(company_name, '') = '';
  END IF;
  UPDATE public.company_claims SET status = CASE WHEN _approve THEN 'approved' ELSE 'rejected' END,
         decision_note = nullif(btrim(_note), ''), decided_by = auth.uid(), decided_at = now() WHERE id = _id;

  v_head := CASE WHEN _approve THEN 'Your company request is approved' ELSE 'We could not approve your company request' END;
  v_link := CASE WHEN _approve THEN '/dashboard/company-page' ELSE '/dashboard/claim-company' END;
  BEGIN
    INSERT INTO public.notifications (user_id, type, title, body, link)
    VALUES (c.user_id, 'company_claim_' || CASE WHEN _approve THEN 'approved' ELSE 'rejected' END, v_head,
      c.company || CASE WHEN _approve THEN '. Pay KSh 3,000 for one month to start managing your page.' ELSE coalesce('. ' || nullif(btrim(_note), ''), '') END, v_link);
    PERFORM public.email_party('claim_update', c.user_id, c.id, v_link, jsonb_build_object('heading', v_head, 'company', c.company,
      'message', concat_ws(E'\n\n', nullif(btrim(_note), ''), CASE WHEN _approve THEN 'One step left: pay KSh 3,000 for one month. You can then add your logo, photos, phone number and a short description yourself.' END)));
  EXCEPTION WHEN OTHERS THEN RAISE WARNING 'claim alert failed: %', SQLERRM;
  END;
END;
$$;

-- Reminders 3 days before the month ends and on the day it ends.
CREATE FUNCTION public.remind_company_renewals() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE r record; v_stage text; v_head text; n integer := 0;
BEGIN
  FOR r IN SELECT * FROM public.company_pages WHERE owner_id IS NOT NULL AND paid_until < now() + interval '3 days' AND paid_until > now() - interval '7 days' LOOP
    v_stage := CASE WHEN r.paid_until <= now() THEN 'ended' ELSE 'soon' END;
    CONTINUE WHEN r.last_reminder IS NOT DISTINCT FROM v_stage || r.paid_until::date;
    v_head := CASE v_stage WHEN 'ended' THEN 'Your company page month has ended' ELSE 'Your company page month ends soon' END;
    UPDATE public.company_pages SET last_reminder = v_stage || r.paid_until::date WHERE slug = r.slug;
    INSERT INTO public.notifications (user_id, type, title, body, link)
    VALUES (r.owner_id, 'company_renewal', v_head, r.company || ': pay KSh 3,000 to manage your page for another month.', '/dashboard/company-page');
    PERFORM public.email_party('claim_update', r.owner_id, gen_random_uuid(), '/dashboard/company-page', jsonb_build_object(
      'heading', v_head, 'company', r.company, 'until', to_char(r.paid_until AT TIME ZONE 'Africa/Nairobi', 'DD Mon YYYY'),
      'message', 'Pay KSh 3,000 to manage your page for another month. Your page stays on Foxwood, but you cannot change it until you renew.'));
    n := n + 1;
  END LOOP;
  RETURN n;
END;
$$;
REVOKE ALL ON FUNCTION public.remind_company_renewals() FROM PUBLIC, anon, authenticated;
SELECT cron.schedule('company-renewal-reminders', '0 6 * * *', 'SELECT public.remind_company_renewals();');
