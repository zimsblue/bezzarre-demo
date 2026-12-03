REVOKE ALL ON FUNCTION public.account_paid_order() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.account_completed_refund() FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.seller_fee_settings TO authenticated;
CREATE POLICY "administrators view seller fee settings" ON public.seller_fee_settings FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));