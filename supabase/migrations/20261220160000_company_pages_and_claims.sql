-- Companies claim their directory page; Foxwood staff approve each request.
CREATE TABLE public.company_pages (
  slug text PRIMARY KEY CHECK (slug ~ '^[a-z0-9-]{2,120}$'),
  company text NOT NULL CHECK (char_length(company) BETWEEN 2 AND 160),
  owner_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  about text CHECK (char_length(about) <= 2000),
  services text CHECK (char_length(services) <= 200),
  phone text CHECK (char_length(phone) <= 30),
  email text CHECK (email IS NULL OR email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  website text CHECK (website IS NULL OR (website ~ '^https?://[^\s]+$' AND char_length(website) <= 300)),
  address text CHECK (char_length(address) <= 200),
  logo_url text,
  photos text[] NOT NULL DEFAULT '{}' CHECK (cardinality(photos) <= 5),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX company_pages_owner_idx ON public.company_pages (owner_id);

CREATE TABLE public.company_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL,
  company text NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  contact_name text NOT NULL,
  job_title text NOT NULL,
  phone text NOT NULL,
  work_email text,
  message text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  decision_note text,
  decided_by uuid,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX company_claims_one_pending ON public.company_claims (slug, user_id) WHERE status = 'pending';
CREATE INDEX company_claims_user_idx ON public.company_claims (user_id);

ALTER TABLE public.company_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_claims ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.company_pages, public.company_claims FROM anon, authenticated;
GRANT SELECT ON public.company_pages TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_pages TO authenticated;
GRANT SELECT ON public.company_claims TO authenticated;
GRANT ALL ON public.company_pages, public.company_claims TO service_role;

CREATE POLICY "anyone reads company pages" ON public.company_pages FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "admins add company pages" ON public.company_pages FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "owner or admin edits company page" ON public.company_pages FOR UPDATE TO authenticated
  USING (owner_id = auth.uid() OR public.has_role(auth.uid(), 'admin')) WITH CHECK (owner_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "admins delete company pages" ON public.company_pages FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "own claims or admin" ON public.company_claims FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE FUNCTION public.guard_company_page() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public'
AS $$
DECLARE v_base text := 'https://gtmcxqdasrntpwxiamis.supabase.co/storage/v1/object/public/company-media/' || NEW.slug || '/';
BEGIN
  IF TG_OP = 'UPDATE' THEN
    NEW.slug := OLD.slug; NEW.created_at := OLD.created_at;
    IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin') THEN
      NEW.company := OLD.company; NEW.owner_id := OLD.owner_id;
    END IF;
  END IF;
  v_base := 'https://gtmcxqdasrntpwxiamis.supabase.co/storage/v1/object/public/company-media/' || NEW.slug || '/';
  IF NEW.logo_url IS NOT NULL AND NOT starts_with(NEW.logo_url, v_base) THEN RAISE EXCEPTION 'Please upload the logo here instead of linking to it.'; END IF;
  IF EXISTS (SELECT 1 FROM unnest(NEW.photos) p WHERE NOT starts_with(p, v_base)) THEN RAISE EXCEPTION 'Please upload photos here instead of linking to them.'; END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_company_page() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER guard_company_page BEFORE INSERT OR UPDATE ON public.company_pages FOR EACH ROW EXECUTE FUNCTION public.guard_company_page();

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('company-media', 'company-media', true, 5242880, ARRAY['image/jpeg','image/png','image/webp']);

CREATE FUNCTION public.can_edit_company_media(_name text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT auth.uid() IS NOT NULL AND (public.has_role(auth.uid(), 'admin')
    OR EXISTS (SELECT 1 FROM public.company_pages WHERE slug = split_part(_name, '/', 1) AND owner_id = auth.uid()));
$$;
REVOKE ALL ON FUNCTION public.can_edit_company_media(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_edit_company_media(text) TO authenticated;
CREATE POLICY "company media read" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'company-media' AND public.can_edit_company_media(name));
CREATE POLICY "company media add" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'company-media' AND public.can_edit_company_media(name));
CREATE POLICY "company media delete" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'company-media' AND public.can_edit_company_media(name));

ALTER TABLE public.email_outbox DROP CONSTRAINT email_outbox_kind_check;
ALTER TABLE public.email_outbox ADD CONSTRAINT email_outbox_kind_check
  CHECK (kind IN ('enquiry','viewing','viewing_update','offer','offer_update','message','chat','claim','claim_update','test'));

CREATE FUNCTION public.submit_company_claim(_slug text, _company text, _name text, _job text, _phone text, _email text DEFAULT NULL, _message text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE v_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Please sign in first.'; END IF;
  IF _slug !~ '^[a-z0-9-]{2,120}$' OR char_length(btrim(_company)) NOT BETWEEN 2 AND 160 THEN RAISE EXCEPTION 'Choose a company from the list.'; END IF;
  IF char_length(btrim(_name)) NOT BETWEEN 2 AND 100 THEN RAISE EXCEPTION 'Enter your full name.'; END IF;
  IF char_length(btrim(_job)) NOT BETWEEN 2 AND 100 THEN RAISE EXCEPTION 'Enter your job at the company.'; END IF;
  IF char_length(btrim(_phone)) NOT BETWEEN 7 AND 30 THEN RAISE EXCEPTION 'Enter a valid phone number.'; END IF;
  IF EXISTS (SELECT 1 FROM public.company_pages WHERE slug = _slug AND owner_id = auth.uid()) THEN RAISE EXCEPTION 'You already manage this company.'; END IF;
  IF EXISTS (SELECT 1 FROM public.company_pages WHERE slug = _slug AND owner_id IS NOT NULL) THEN RAISE EXCEPTION 'This company has already been claimed. Please contact Foxwood if that is wrong.'; END IF;
  IF EXISTS (SELECT 1 FROM public.company_claims WHERE slug = _slug AND user_id = auth.uid() AND status = 'pending') THEN RAISE EXCEPTION 'We already have your request and are checking it.'; END IF;
  IF (SELECT count(*) FROM public.company_claims WHERE user_id = auth.uid() AND created_at > now() - interval '1 day') >= 5 THEN RAISE EXCEPTION 'You have sent several requests today. Please try again tomorrow.'; END IF;

  INSERT INTO public.company_claims (slug, company, user_id, contact_name, job_title, phone, work_email, message)
  VALUES (_slug, btrim(_company), auth.uid(), btrim(_name), btrim(_job), btrim(_phone), nullif(left(btrim(_email), 255), ''), nullif(left(btrim(_message), 1000), ''))
  RETURNING id INTO v_id;

  BEGIN
    INSERT INTO public.notifications (user_id, type, title, body, link)
    SELECT user_id, 'company_claim', 'A company wants to claim its page', btrim(_company) || ': ' || btrim(_name) || ', ' || btrim(_job), '/admin/companies'
      FROM public.user_roles WHERE role = 'admin';
    PERFORM public.email_party('claim', r.user_id, v_id, '/admin/companies', jsonb_build_object(
        'heading', 'A company wants to claim its page', 'company', btrim(_company), 'name', btrim(_name), 'job', btrim(_job),
        'phone', btrim(_phone), 'email', nullif(btrim(_email), ''), 'message', nullif(btrim(_message), '')))
      FROM public.user_roles r WHERE r.role = 'admin';
  EXCEPTION WHEN OTHERS THEN RAISE WARNING 'claim alert failed: %', SQLERRM;
  END;
END;
$$;
REVOKE ALL ON FUNCTION public.submit_company_claim(text, text, text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_company_claim(text, text, text, text, text, text, text) TO authenticated;

CREATE FUNCTION public.decide_company_claim(_id uuid, _approve boolean, _note text DEFAULT NULL) RETURNS void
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

  v_head := CASE WHEN _approve THEN 'You can now manage your company page' ELSE 'We could not approve your company request' END;
  v_link := CASE WHEN _approve THEN '/dashboard/company-page' ELSE '/dashboard/claim-company' END;
  BEGIN
    INSERT INTO public.notifications (user_id, type, title, body, link)
    VALUES (c.user_id, 'company_claim_' || CASE WHEN _approve THEN 'approved' ELSE 'rejected' END, v_head, c.company || coalesce('. ' || nullif(btrim(_note), ''), ''), v_link);
    PERFORM public.email_party('claim_update', c.user_id, c.id, v_link, jsonb_build_object('heading', v_head, 'company', c.company,
      'message', coalesce(nullif(btrim(_note), ''), CASE WHEN _approve THEN 'Add your logo, photos, phone number and a short description. Changes show on Foxwood straight away.' END)));
  EXCEPTION WHEN OTHERS THEN RAISE WARNING 'claim alert failed: %', SQLERRM;
  END;
END;
$$;
REVOKE ALL ON FUNCTION public.decide_company_claim(uuid, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decide_company_claim(uuid, boolean, text) TO authenticated;
