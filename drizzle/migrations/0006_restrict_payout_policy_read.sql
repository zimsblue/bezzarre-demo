DROP POLICY IF EXISTS "policy readable by sellers" ON public.seller_payout_policy;
CREATE POLICY "policy readable by signed-in users" ON public.seller_payout_policy
FOR SELECT TO authenticated
USING (id = true AND auth.uid() IS NOT NULL);
REVOKE SELECT ON public.seller_payout_policy FROM anon;