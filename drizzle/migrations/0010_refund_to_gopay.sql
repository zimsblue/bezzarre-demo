CREATE OR REPLACE FUNCTION public.complete_refund(_refund_id uuid)
 RETURNS refunds
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _r public.refunds; _o public.orders;
BEGIN
  SELECT * INTO _r FROM public.refunds WHERE id = _refund_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Refund not found'; END IF;
  IF _r.status = 'COMPLETED' THEN RETURN _r; END IF;
  IF _r.status NOT IN ('APPROVED','PROCESSING') THEN RAISE EXCEPTION 'Refund is not approved'; END IF;
  IF _r.payout_account_encrypted IS NULL THEN RAISE EXCEPTION 'GoPay details missing'; END IF;
  SELECT * INTO _o FROM public.orders WHERE id = _r.order_id FOR UPDATE;
  IF _o.status <> 'PAID' THEN RAISE EXCEPTION 'Order is not in a refundable state'; END IF;
  UPDATE public.orders SET status = 'REFUNDED', updated_at = now() WHERE id = _o.id;
  UPDATE public.refunds SET status = 'COMPLETED', completed_at = now(), processed_at = COALESCE(processed_at, now())
  WHERE id = _r.id RETURNING * INTO _r;
  RETURN _r;
END; $function$;
REVOKE EXECUTE ON FUNCTION public.complete_refund(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_refund(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_reveal_refund_account(_refund uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE r public.refunds; BEGIN
 IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Administrator access required'; END IF;
 SELECT * INTO r FROM public.refunds WHERE id=_refund;
 IF NOT FOUND OR r.payout_account_encrypted IS NULL THEN RAISE EXCEPTION 'Account unavailable'; END IF;
 INSERT INTO public.payout_admin_audit(actor_id,action,detail) VALUES (auth.uid(),'refund_account_revealed',jsonb_build_object('refund_id',r.id));
 RETURN r.payout_account_encrypted;
END $function$;
REVOKE EXECUTE ON FUNCTION public.admin_reveal_refund_account(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_reveal_refund_account(uuid) TO authenticated, service_role;