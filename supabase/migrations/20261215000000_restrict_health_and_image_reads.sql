DROP POLICY IF EXISTS "Public read health status" ON public.health_checks;

DROP POLICY IF EXISTS "Signed-in read blog-images" ON storage.objects;
CREATE POLICY "Users read own blog-images"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'blog-images'
  AND (
    (storage.foldername(name))[1] = (select auth.uid()::text)
    OR (select public.has_role((select auth.uid()), 'admin'::public.app_role))
  )
);

DROP POLICY IF EXISTS "Property images readable by authenticated" ON storage.objects;
DROP POLICY IF EXISTS "Property images readable by anon" ON storage.objects;
CREATE POLICY "Property image owner read"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'property-images'
  AND public.owns_property_image_path(name)
);