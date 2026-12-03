CREATE OR REPLACE FUNCTION public.wallet_pay_order(_user_id uuid, _order_id uuid)
RETURNS public.orders LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _o public.orders; _w public.wallets; _ref TEXT; _payment_id UUID;
BEGIN
  SELECT * INTO _o FROM public.orders WHERE id = _order_id AND user_id = _user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found'; END IF;
  IF _o.status <> 'PENDING' THEN RAISE EXCEPTION 'Order is not payable (status %)', _o.status; END IF;
  IF EXISTS (SELECT 1 FROM public.payments WHERE order_id = _order_id AND status = 'PENDING' AND provider = 'MIDTRANS') THEN
    RAISE EXCEPTION 'A Midtrans payment is pending for this order; verify or complete it first';
  END IF;
  PERFORM public.ensure_user_setup(_user_id);
  SELECT * INTO _w FROM public.wallets WHERE user_id = _user_id FOR UPDATE;
  IF _w.balance < _o.total_amount THEN RAISE EXCEPTION 'Insufficient wallet balance'; END IF;
  _ref := 'WLT-' || _o.order_number;
  INSERT INTO public.payments(payment_reference, user_id, order_id, purpose, provider, amount, status, paid_at)
  VALUES (_ref, _user_id, _o.id, 'ORDER', 'WALLET', _o.total_amount, 'PAID', now()) RETURNING id INTO _payment_id;
  UPDATE public.wallets SET balance = balance - _o.total_amount, updated_at = now() WHERE id = _w.id;
  INSERT INTO public.wallet_transactions(wallet_id, user_id, type, direction, amount, balance_before, balance_after, reference_id, order_id, payment_id, description)
  VALUES (_w.id, _user_id, 'PURCHASE', 'DEBIT', _o.total_amount, _w.balance, _w.balance - _o.total_amount, _ref, _o.id, _payment_id, 'Payment for order ' || _o.order_number);
  UPDATE public.orders SET status = 'PAID', payment_method = 'WALLET', paid_at = now(), updated_at = now()
  WHERE id = _o.id RETURNING * INTO _o;
  RETURN _o;
END; $$;
REVOKE EXECUTE ON FUNCTION public.wallet_pay_order(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wallet_pay_order(uuid, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.settle_midtrans_payment(_reference text, _notification_key text, _status public.payment_status, _gross_amount bigint, _transaction_id text, _payment_type text, _payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _p public.payments; _o public.orders; _duplicate boolean := false;
BEGIN
  SELECT * INTO _p FROM public.payments WHERE payment_reference = _reference FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown payment reference'; END IF;
  IF _p.provider <> 'MIDTRANS' THEN RAISE EXCEPTION 'Not a Midtrans payment'; END IF;
  IF _p.amount <> _gross_amount THEN RAISE EXCEPTION 'Amount mismatch'; END IF;
  IF _p.order_id IS NOT NULL THEN
    SELECT * INTO _o FROM public.orders WHERE id = _p.order_id FOR UPDATE;
    IF _o.total_amount <> _p.amount THEN RAISE EXCEPTION 'Order amount mismatch'; END IF;
    IF _o.status NOT IN ('PENDING','PAID') THEN RAISE EXCEPTION 'Order cannot accept payment'; END IF;
    IF _o.status = 'PAID' AND _o.payment_method <> 'MIDTRANS' THEN RAISE EXCEPTION 'Order already paid by another method'; END IF;
  END IF;
  INSERT INTO public.payment_notifications(payment_reference, notification_key, transaction_status, payload, processed)
  VALUES (_reference, _notification_key, COALESCE(_payload->>'transaction_status', ''), _payload, true)
  ON CONFLICT (notification_key) DO NOTHING;
  IF NOT FOUND THEN _duplicate := true; END IF;
  IF _duplicate OR _p.status = 'PAID' THEN
    RETURN jsonb_build_object('ok', true, 'duplicate', true, 'status', _p.status, 'orderId', _p.order_id);
  END IF;
  IF _p.status <> 'PENDING' THEN
    RAISE EXCEPTION 'Payment is no longer pending';
  END IF;
  UPDATE public.payments SET status = _status, midtrans_transaction_id = _transaction_id,
    midtrans_payment_type = _payment_type, raw_notification = _payload,
    paid_at = CASE WHEN _status = 'PAID' THEN now() ELSE NULL END, updated_at = now()
  WHERE id = _p.id;
  IF _status = 'PAID' THEN
    IF _p.purpose = 'WALLET_TOPUP' THEN
      PERFORM public.wallet_credit(_p.user_id, _p.amount, 'TOPUP', 'TOP-' || _p.payment_reference, NULL, _p.id, 'Wallet top up via Midtrans');
    ELSIF _p.order_id IS NOT NULL THEN
      UPDATE public.orders SET status = 'PAID', payment_method = 'MIDTRANS', paid_at = now(), updated_at = now()
      WHERE id = _p.order_id AND status = 'PENDING';
    END IF;
  END IF;
  RETURN jsonb_build_object('ok', true, 'duplicate', false, 'status', _status, 'orderId', _p.order_id);
END; $$;
REVOKE EXECUTE ON FUNCTION public.settle_midtrans_payment(text, text, public.payment_status, bigint, text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_midtrans_payment(text, text, public.payment_status, bigint, text, text, jsonb) TO service_role;