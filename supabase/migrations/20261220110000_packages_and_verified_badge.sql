-- Listing packages: more listings per package.
UPDATE public.listing_packages SET price = 500,  max_listings = 2, description = 'Two listings with standard visibility.' WHERE slug = 'basic';
UPDATE public.listing_packages SET price = 1000, max_listings = 4, description = 'Four listings with more photos and lead tools.' WHERE slug = 'standard';
UPDATE public.listing_packages SET price = 2500, max_listings = 6, description = 'Featured category placement, six listings, full analytics.' WHERE slug = 'premium';

UPDATE public.faq_items
   SET question = 'How much does it cost to list a property?',
       answer = 'Listing packages start at KSh 500, which covers two listings. Bigger packages add more listings, photos and better placement. See our Listing Packages page for details.'
 WHERE question = 'Is listing free?';

-- The "Verified" badge follows the checks our team has ticked, so it can never contradict the score.
-- Needs proof of ownership, and for land the title deed as well.
CREATE OR REPLACE FUNCTION public.sync_property_verified()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_id uuid := COALESCE(NEW.property_id, OLD.property_id);
  v_ok boolean;
BEGIN
  SELECT EXISTS (SELECT 1 FROM public.property_verification_checks c
                  WHERE c.property_id = v_id AND c.criterion_key = 'ownership' AND c.passed)
     AND (p.property_type !~* '(land|plot|farm)'
          OR EXISTS (SELECT 1 FROM public.property_verification_checks c
                      WHERE c.property_id = v_id AND c.criterion_key = 'title_deed' AND c.passed))
    INTO v_ok
    FROM public.properties p WHERE p.id = v_id;

  UPDATE public.properties
     SET verified = v_ok,
         verified_at = CASE WHEN v_ok THEN now() END,
         verified_by = CASE WHEN v_ok THEN auth.uid() END
   WHERE id = v_id AND verified IS DISTINCT FROM v_ok;
  RETURN NULL;
END;
$function$;
REVOKE ALL ON FUNCTION public.sync_property_verified() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_pvc_sync_verified ON public.property_verification_checks;
CREATE TRIGGER trg_pvc_sync_verified
AFTER INSERT OR UPDATE OR DELETE ON public.property_verification_checks
FOR EACH ROW EXECUTE FUNCTION public.sync_property_verified();

-- Listings badged without any recorded check lose the badge until the checks are ticked.
UPDATE public.properties p SET verified = false, verified_at = NULL, verified_by = NULL
 WHERE p.verified AND NOT EXISTS (
   SELECT 1 FROM public.property_verification_checks c
    WHERE c.property_id = p.id AND c.criterion_key = 'ownership' AND c.passed);
