-- Enquiry alerts say exactly which property: location, price, size, reference and link.
CREATE OR REPLACE FUNCTION public.alert_new_inquiry() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE p record; v_loc text; v_ref text; v_where text;
BEGIN
  BEGIN
    SELECT id, title, slug, price, price_suffix, size, property_type, category, county,
           CASE WHEN area = lower(area) THEN initcap(nullif(btrim(area), '')) ELSE btrim(area) END AS area,
           CASE WHEN town = lower(town) THEN initcap(nullif(btrim(town), '')) ELSE btrim(town) END AS town
      INTO p FROM public.properties WHERE id::text = NEW.property_key;
    v_loc := concat_ws(', ', CASE WHEN lower(p.area) IS DISTINCT FROM lower(p.town) THEN p.area END, p.town, p.county);
    v_ref := 'FOX-' || upper(left(replace(p.id::text, '-', ''), 8));
    v_where := coalesce(p.title, 'Property') || coalesce(' in ' || nullif(v_loc, ''), '');
    PERFORM public.queue_alert('enquiry', NEW.owner_id, NEW.email,
      'New enquiry from ' || left(NEW.name, 80), v_where || coalesce(' (' || v_ref || ')', '') || ': ' || NEW.message,
      jsonb_build_object('ref', NEW.id, 'property', coalesce(p.title, 'Property'), 'location', nullif(v_loc, ''),
        'price', 'KSh ' || to_char(p.price, 'FM999,999,999,999') || coalesce(p.price_suffix, ''),
        'size', nullif(btrim(p.size), ''), 'type', concat_ws(' · ', p.property_type, p.category), 'reference', v_ref,
        'path', '/properties/' || coalesce(p.slug, p.id::text),
        'name', NEW.name, 'phone', NEW.phone, 'email', NEW.email,
        'preferred_date', to_char(NEW.preferred_date, 'DD Mon YYYY'), 'message', NEW.message));
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'enquiry alert failed: %', SQLERRM; -- an alert problem must never lose the enquiry
  END;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.alert_new_inquiry() FROM PUBLIC, anon, authenticated;
