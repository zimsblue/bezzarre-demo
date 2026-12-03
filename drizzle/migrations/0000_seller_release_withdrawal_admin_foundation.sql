ALTER TABLE public.seller_balances ADD COLUMN held_balance bigint NOT NULL DEFAULT 0 CHECK (held_balance >= 0), ADD COLUMN withdrawal_reserved bigint NOT NULL DEFAULT 0 CHECK (withdrawal_reserved >= 0);
UPDATE public.seller_balances SET held_balance = reserved_balance;
ALTER TABLE public.seller_balances ADD CONSTRAINT seller_three_bucket_partition CHECK (net_earnings = held_balance + available_balance + withdrawal_reserved AND reserved_balance = held_balance + withdrawal_reserved);
ALTER TABLE public.orders ADD COLUMN completed_at timestamptz;
CREATE TABLE public.seller_payout_policy (id boolean PRIMARY KEY DEFAULT true CHECK (id), release_days integer NOT NULL DEFAULT 5 CHECK (release_days BETWEEN 0 AND 365), minimum_amount bigint NOT NULL DEFAULT 5000 CHECK (minimum_amount > 0), maximum_amount bigint NOT NULL DEFAULT 500000 CHECK (maximum_amount > 0), daily_limit bigint NOT NULL DEFAULT 1000000 CHECK (daily_limit > 0), cooldown_hours integer NOT NULL DEFAULT 48 CHECK (cooldown_hours BETWEEN 0 AND 720), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.seller_payout_policy TO authenticated;
GRANT ALL ON public.seller_payout_policy TO service_role;
ALTER TABLE public.seller_payout_policy ENABLE ROW LEVEL SECURITY;
CREATE POLICY "policy readable by sellers" ON public.seller_payout_policy FOR SELECT TO authenticated USING (true);
CREATE TABLE public.order_disputes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid NOT NULL REFERENCES public.orders(id), user_id uuid NOT NULL REFERENCES public.profiles(id), reason text NOT NULL CHECK (length(trim(reason)) BETWEEN 10 AND 1000), status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')), created_at timestamptz NOT NULL DEFAULT now(), closed_at timestamptz);
GRANT SELECT, INSERT (order_id,user_id,reason) ON public.order_disputes TO authenticated;
GRANT ALL ON public.order_disputes TO service_role;
ALTER TABLE public.order_disputes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "buyer reads disputes" ON public.order_disputes FOR SELECT TO authenticated USING (user_id=auth.uid());
CREATE POLICY "buyer opens dispute" ON public.order_disputes FOR INSERT TO authenticated WITH CHECK (user_id=auth.uid() AND status='open' AND EXISTS (SELECT 1 FROM public.orders o WHERE o.id=order_id AND o.user_id=auth.uid() AND o.status='PAID'));
CREATE UNIQUE INDEX order_disputes_one_open ON public.order_disputes(order_id) WHERE status='open';
CREATE INDEX order_disputes_order_status ON public.order_disputes(order_id,status);
CREATE TABLE public.payout_admin_audit (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor_id uuid, action text NOT NULL, seller_id uuid, withdrawal_id uuid REFERENCES public.withdrawal_requests(id), detail jsonb NOT NULL DEFAULT '{}'::jsonb, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.payout_admin_audit TO authenticated;
GRANT ALL ON public.payout_admin_audit TO service_role;
ALTER TABLE public.payout_admin_audit ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin audit read" ON public.payout_admin_audit FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE TABLE public.payout_fee_revenue (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), withdrawal_id uuid NOT NULL UNIQUE REFERENCES public.withdrawal_requests(id), amount bigint NOT NULL CHECK (amount > 0), reference_id text NOT NULL UNIQUE, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.payout_fee_revenue TO authenticated;
GRANT ALL ON public.payout_fee_revenue TO service_role;
ALTER TABLE public.payout_fee_revenue ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin fee revenue read" ON public.payout_fee_revenue FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
ALTER TABLE public.withdrawal_requests ADD COLUMN transfer_note text, ADD COLUMN payout_channel text CHECK (payout_channel IN ('manual','iris_sandbox'));
CREATE OR REPLACE FUNCTION public.record_seller_movement(_seller uuid, _type public.seller_earning_type, _direction public.wallet_tx_direction, _amount bigint, _reference text, _order uuid, _item uuid, _product uuid, _payment uuid, _refund uuid, _metadata jsonb DEFAULT '{}'::jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE b public.seller_balances; delta bigint; held_delta bigint; available_delta bigint := 0; BEGIN
 IF _amount <= 0 THEN RETURN; END IF;
 INSERT INTO public.seller_balances(seller_id) VALUES (_seller) ON CONFLICT (seller_id) DO NOTHING;
 SELECT * INTO b FROM public.seller_balances WHERE seller_id=_seller FOR UPDATE;
 IF EXISTS (SELECT 1 FROM public.seller_earnings_ledger WHERE reference_id=_reference) THEN RETURN; END IF;
 delta := CASE WHEN _direction='CREDIT' THEN _amount ELSE -_amount END;
 held_delta := delta;
 IF _type='REFUND' AND b.held_balance < _amount THEN held_delta := -b.held_balance; available_delta := -(_amount-b.held_balance); END IF;
 IF b.net_earnings+delta < 0 OR b.available_balance+available_delta < 0 THEN RAISE EXCEPTION 'Seller earnings underflow; refund requires manual reconciliation'; END IF;
 UPDATE public.seller_balances SET net_earnings=net_earnings+delta, held_balance=held_balance+held_delta, reserved_balance=reserved_balance+held_delta, available_balance=available_balance+available_delta, gross_sales=gross_sales+CASE WHEN _type='SALE' THEN _amount ELSE 0 END, updated_at=now() WHERE seller_id=_seller;
 INSERT INTO public.seller_earnings_ledger(seller_id,type,direction,amount,balance_before,balance_after,reserved_before,reserved_after,reference_id,order_id,order_item_id,product_id,payment_id,refund_id,metadata)
 VALUES (_seller,_type,_direction,_amount,b.net_earnings,b.net_earnings+delta,b.reserved_balance,b.reserved_balance+held_delta,_reference,_order,_item,_product,_payment,_refund,_metadata || jsonb_build_object('held_delta',held_delta,'available_delta',available_delta));
END $$;
REVOKE ALL ON FUNCTION public.record_seller_movement(uuid,public.seller_earning_type,public.wallet_tx_direction,bigint,text,uuid,uuid,uuid,uuid,uuid,jsonb) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.confirm_order_completion(_order uuid) RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE o public.orders; BEGIN
 SELECT * INTO o FROM public.orders WHERE id=_order AND user_id=auth.uid() FOR UPDATE;
 IF NOT FOUND OR o.status <> 'PAID' THEN RAISE EXCEPTION 'Only the buyer can complete a paid order'; END IF;
 IF o.completed_at IS NULL THEN UPDATE public.orders SET completed_at=now(),updated_at=now() WHERE id=_order RETURNING * INTO o; END IF;
 RETURN o.completed_at;
END $$;
REVOKE ALL ON FUNCTION public.confirm_order_completion(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.confirm_order_completion(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.release_matured_earnings(_seller uuid) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE b public.seller_balances; line record; days integer; released integer := 0; BEGIN
 SELECT release_days INTO days FROM public.seller_payout_policy WHERE id=true;
 days := COALESCE(days,5);
 SELECT * INTO b FROM public.seller_balances WHERE seller_id=_seller FOR UPDATE;
 IF NOT FOUND THEN RETURN 0; END IF;
 FOR line IN SELECT i.id, i.order_id, i.product_id, o.completed_at, s.payment_id, (s.amount-COALESCE(f.amount,0)) AS net_amount
 FROM public.order_items i JOIN public.orders o ON o.id=i.order_id
 JOIN public.seller_earnings_ledger s ON s.reference_id='SALE-'||i.id AND s.type='SALE'
 LEFT JOIN public.seller_earnings_ledger f ON f.reference_id='FEE-'||i.id AND f.type='PLATFORM_FEE'
 WHERE i.seller_id=_seller AND o.status='PAID' AND o.completed_at IS NOT NULL AND o.completed_at <= now()-make_interval(days=>days)
 AND NOT EXISTS (SELECT 1 FROM public.refunds r WHERE r.order_id=o.id AND r.status IN ('REQUESTED','APPROVED','PROCESSING','COMPLETED'))
 AND NOT EXISTS (SELECT 1 FROM public.order_disputes d WHERE d.order_id=o.id AND d.status='open')
 AND NOT EXISTS (SELECT 1 FROM public.seller_earnings_ledger l WHERE l.reference_id='EARN-REL-'||i.id)
 ORDER BY i.id LOOP
 IF line.net_amount <= 0 THEN CONTINUE; END IF;
 IF b.held_balance < line.net_amount THEN RAISE EXCEPTION 'Held earnings insufficient for release'; END IF;
 UPDATE public.seller_balances SET held_balance=held_balance-line.net_amount,reserved_balance=reserved_balance-line.net_amount,available_balance=available_balance+line.net_amount,updated_at=now() WHERE seller_id=_seller;
 INSERT INTO public.seller_earnings_ledger(seller_id,type,direction,amount,balance_before,balance_after,reserved_before,reserved_after,reference_id,order_id,order_item_id,product_id,payment_id,metadata)
 VALUES (_seller,'RELEASE','DEBIT',line.net_amount,b.net_earnings,b.net_earnings,b.reserved_balance,b.reserved_balance-line.net_amount,'EARN-REL-'||line.id,line.order_id,line.id,line.product_id,line.payment_id,jsonb_build_object('from','held','to','available','release_days',days));
 b.held_balance := b.held_balance-line.net_amount; b.reserved_balance := b.reserved_balance-line.net_amount; released := released+1;
 END LOOP; RETURN released;
END $$;
REVOKE ALL ON FUNCTION public.release_matured_earnings(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.release_matured_earnings(uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.request_seller_withdrawal(_seller uuid,_amount bigint,_key uuid) RETURNS public.withdrawal_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE b public.seller_balances; p public.seller_payout_profiles; w public.withdrawal_requests; policy public.seller_payout_policy; fee bigint; daily bigint; BEGIN
 IF _seller IS NULL OR _amount IS NULL OR _key IS NULL OR _amount<=0 THEN RAISE EXCEPTION 'Invalid withdrawal request'; END IF;
 SELECT * INTO b FROM public.seller_balances WHERE seller_id=_seller FOR UPDATE;
 SELECT * INTO w FROM public.withdrawal_requests WHERE seller_id=_seller AND idempotency_key=_key;
 IF FOUND THEN IF w.amount<>_amount THEN RAISE EXCEPTION 'Idempotency key used with another amount'; END IF; RETURN w; END IF;
 SELECT * INTO policy FROM public.seller_payout_policy WHERE id=true;
 IF NOT FOUND THEN RAISE EXCEPTION 'Payout policy is not configured'; END IF;
 fee := CASE WHEN _amount<10000 THEN 500 WHEN _amount<=100000 THEN 1000 ELSE 1500 END;
 IF _amount<policy.minimum_amount OR _amount<=fee THEN RAISE EXCEPTION 'Amount below minimum or fee'; END IF;
 IF _amount>policy.maximum_amount THEN RAISE EXCEPTION 'Amount exceeds per-request limit'; END IF;
 SELECT COALESCE(sum(amount),0) INTO daily FROM public.withdrawal_requests WHERE seller_id=_seller AND created_at>=date_trunc('day',now() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta' AND created_at<(date_trunc('day',now() AT TIME ZONE 'Asia/Jakarta')+interval '1 day') AT TIME ZONE 'Asia/Jakarta' AND status NOT IN ('rejected','failed');
 IF daily+_amount>policy.daily_limit THEN RAISE EXCEPTION 'Daily withdrawal limit exceeded'; END IF;
 IF b.seller_id IS NULL OR b.available_balance<_amount THEN RAISE EXCEPTION 'Insufficient available seller earnings'; END IF;
 SELECT * INTO p FROM public.seller_payout_profiles WHERE seller_id=_seller AND verification_status='verified' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'A verified payout account is required'; END IF;
 IF p.updated_at > now()-make_interval(hours=>policy.cooldown_hours) THEN RAISE EXCEPTION 'Bank account cooldown is active'; END IF;
 INSERT INTO public.withdrawal_requests(seller_id,amount,fee,idempotency_key,bank_code,account_last4) VALUES (_seller,_amount,fee,_key,p.bank_code,p.account_last4) RETURNING * INTO w;
 UPDATE public.seller_balances SET available_balance=available_balance-_amount,withdrawal_reserved=withdrawal_reserved+_amount,reserved_balance=reserved_balance+_amount,updated_at=now() WHERE seller_id=_seller;
 INSERT INTO public.seller_earnings_ledger(seller_id,type,direction,amount,balance_before,balance_after,reserved_before,reserved_after,reference_id,metadata) VALUES (_seller,'RESERVATION','CREDIT',_amount,b.net_earnings,b.net_earnings,b.reserved_balance,b.reserved_balance+_amount,'WD-RES-'||w.id,jsonb_build_object('withdrawal_id',w.id,'from','available','to','withdrawal_reserved','fee',fee));
 RETURN w;
END $$;
REVOKE ALL ON FUNCTION public.request_seller_withdrawal(uuid,bigint,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.request_seller_withdrawal(uuid,bigint,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.review_seller_withdrawal(_id uuid,_action text,_reason text DEFAULT NULL) RETURNS public.withdrawal_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE w public.withdrawal_requests; b public.seller_balances; BEGIN
 SELECT * INTO w FROM public.withdrawal_requests WHERE id=_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Withdrawal not found'; END IF;
 IF _action='approve' AND w.status='pending' THEN UPDATE public.withdrawal_requests SET status='approved',approved_at=now(),updated_at=now() WHERE id=_id RETURNING * INTO w;
 ELSIF _action IN ('reject','fail') AND ((_action='reject' AND w.status IN ('pending','approved')) OR (_action='fail' AND w.status IN ('approved','processing'))) THEN
 SELECT * INTO b FROM public.seller_balances WHERE seller_id=w.seller_id FOR UPDATE;
 IF b.withdrawal_reserved<w.amount THEN RAISE EXCEPTION 'Insufficient withdrawal reservation'; END IF;
 UPDATE public.seller_balances SET withdrawal_reserved=withdrawal_reserved-w.amount,reserved_balance=reserved_balance-w.amount,available_balance=available_balance+w.amount,updated_at=now() WHERE seller_id=w.seller_id;
 INSERT INTO public.seller_earnings_ledger(seller_id,type,direction,amount,balance_before,balance_after,reserved_before,reserved_after,reference_id,metadata) VALUES (w.seller_id,'RELEASE','DEBIT',w.amount,b.net_earnings,b.net_earnings,b.reserved_balance,b.reserved_balance-w.amount,'WD-REL-'||w.id,jsonb_build_object('withdrawal_id',w.id,'from','withdrawal_reserved','to','available'));
 UPDATE public.withdrawal_requests SET status=CASE WHEN _action='reject' THEN 'rejected' ELSE 'failed' END,failure_reason=_reason,completed_at=now(),updated_at=now() WHERE id=_id RETURNING * INTO w;
 ELSE RAISE EXCEPTION 'Invalid withdrawal transition'; END IF;
 RETURN w;
END $$;
REVOKE ALL ON FUNCTION public.review_seller_withdrawal(uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.review_seller_withdrawal(uuid,text,text) TO service_role;
CREATE OR REPLACE FUNCTION public.finalize_seller_withdrawal(_id uuid,_reference text,_channel text) RETURNS public.withdrawal_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE w public.withdrawal_requests; b public.seller_balances; BEGIN
 SELECT * INTO w FROM public.withdrawal_requests WHERE id=_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Withdrawal not found'; END IF;
 IF w.status='paid' THEN IF w.provider_reference IS DISTINCT FROM _reference THEN RAISE EXCEPTION 'Reference mismatch'; END IF; RETURN w; END IF;
 IF w.status NOT IN ('approved','processing') OR _reference IS NULL OR length(trim(_reference))<3 OR _channel NOT IN ('manual','iris_sandbox') THEN RAISE EXCEPTION 'Invalid payout finalization'; END IF;
 IF w.status='processing' AND (_channel<>'iris_sandbox' OR w.provider_reference IS DISTINCT FROM _reference) THEN RAISE EXCEPTION 'Payout reference mismatch'; END IF;
 SELECT * INTO b FROM public.seller_balances WHERE seller_id=w.seller_id FOR UPDATE;
 IF b.withdrawal_reserved<w.amount THEN RAISE EXCEPTION 'Insufficient withdrawal reservation'; END IF;
 UPDATE public.seller_balances SET net_earnings=net_earnings-w.amount,withdrawal_reserved=withdrawal_reserved-w.amount,reserved_balance=reserved_balance-w.amount,updated_at=now() WHERE seller_id=w.seller_id;
 INSERT INTO public.seller_earnings_ledger(seller_id,type,direction,amount,balance_before,balance_after,reserved_before,reserved_after,reference_id,metadata) VALUES (w.seller_id,'WITHDRAWAL_DEBIT','DEBIT',w.amount,b.net_earnings,b.net_earnings-w.amount,b.reserved_balance,b.reserved_balance-w.amount,'WD-PAID-'||w.id,jsonb_build_object('withdrawal_id',w.id,'fee',w.fee,'net_transfer',w.amount-w.fee,'channel',_channel));
 IF w.fee>0 THEN INSERT INTO public.payout_fee_revenue(withdrawal_id,amount,reference_id) VALUES (w.id,w.fee,'WD-FEE-'||w.id); END IF;
 UPDATE public.withdrawal_requests SET status='paid',provider_reference=_reference,payout_channel=_channel,completed_at=now(),updated_at=now() WHERE id=_id RETURNING * INTO w;
 RETURN w;
END $$;
REVOKE ALL ON FUNCTION public.finalize_seller_withdrawal(uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_seller_withdrawal(uuid,text,text) TO service_role;