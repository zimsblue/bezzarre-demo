DROP POLICY "seller withdrawals read" ON public.withdrawal_requests;
CREATE POLICY "seller withdrawals read" ON public.withdrawal_requests FOR SELECT TO authenticated USING (seller_id = auth.uid());