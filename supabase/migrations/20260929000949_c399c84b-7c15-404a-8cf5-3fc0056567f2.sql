REVOKE ALL ON public.seller_fee_settings, public.seller_balances, public.seller_earnings_ledger FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.seller_fee_settings, public.seller_balances, public.seller_earnings_ledger TO authenticated;
REVOKE ALL ON FUNCTION public.record_seller_movement(uuid,public.seller_earning_type,public.wallet_tx_direction,bigint,text,uuid,uuid,uuid,uuid,uuid,jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.account_paid_order() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.account_completed_refund() FROM PUBLIC, anon, authenticated;