REVOKE ALL ON public.products FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.products TO anon, authenticated;
GRANT INSERT (name, description, price, product_type, is_refundable, stock, image_url, is_active) ON public.products TO authenticated;
GRANT UPDATE (name, description, price, product_type, is_refundable, stock, image_url, is_active) ON public.products TO authenticated;