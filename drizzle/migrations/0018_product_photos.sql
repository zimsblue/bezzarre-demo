CREATE POLICY "product_photos_insert_own" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'product-photos' AND (storage.foldername(name))[1] = (select auth.uid())::text AND lower(name) ~ '\.(jpg|jpeg|png|webp)$');
CREATE POLICY "product_photos_delete_own" ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'product-photos' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "product_photos_select_own" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'product-photos' AND (storage.foldername(name))[1] = (select auth.uid())::text);
ALTER TABLE public.products ADD COLUMN photo_paths text[] NOT NULL DEFAULT '{}' CONSTRAINT products_photo_paths_max4 CHECK (cardinality(photo_paths) <= 4);
GRANT SELECT (photo_paths), INSERT (photo_paths) ON public.products TO authenticated;
GRANT SELECT (photo_paths) ON public.products TO anon;
GRANT ALL ON public.products TO service_role;