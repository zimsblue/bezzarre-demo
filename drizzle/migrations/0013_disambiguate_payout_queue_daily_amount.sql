CREATE OR REPLACE FUNCTION public.queue_matured_seller_payouts()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  seller record;
  balance public.seller_balances;
  profile public.seller_payout_profiles;
  policy public.seller_payout_policy;
  daily bigint;
  amount bigint;
  total integer := 0;
  day_start timestamptz := date_trunc('day', now() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta';
BEGIN
  SELECT * INTO policy FROM public.seller_payout_policy WHERE id = true;
  IF NOT FOUND THEN RETURN 0; END IF;
  FOR seller IN SELECT seller_id FROM public.seller_balances WHERE available_balance > 0 ORDER BY seller_id LOOP
    BEGIN
      SELECT * INTO balance FROM public.seller_balances WHERE seller_id = seller.seller_id FOR UPDATE;
      IF balance.available_balance <= 0 THEN CONTINUE; END IF;
      SELECT * INTO profile FROM public.seller_payout_profiles WHERE seller_id = seller.seller_id AND verification_status = 'verified';
      IF NOT FOUND THEN CONTINUE; END IF;
      IF profile.account_changed_at > now() - make_interval(hours => policy.cooldown_hours) THEN CONTINUE; END IF;
      IF EXISTS (SELECT 1 FROM public.withdrawal_requests WHERE seller_id = seller.seller_id AND status IN ('pending', 'approved', 'processing')) THEN CONTINUE; END IF;
      SELECT COALESCE(sum(w.amount), 0) INTO daily FROM public.withdrawal_requests w
      WHERE w.seller_id = seller.seller_id
        AND w.created_at >= day_start
        AND w.created_at < day_start + interval '1 day'
        AND w.status NOT IN ('rejected', 'failed');
      amount := LEAST(balance.available_balance, policy.maximum_amount, policy.daily_limit - daily);
      IF amount < policy.minimum_amount THEN CONTINUE; END IF;
      PERFORM public.request_seller_withdrawal(seller.seller_id, amount, gen_random_uuid());
      total := total + 1;
    EXCEPTION WHEN OTHERS THEN
      CONTINUE;
    END;
  END LOOP;
  RETURN total;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.queue_matured_seller_payouts() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.queue_matured_seller_payouts() TO service_role;