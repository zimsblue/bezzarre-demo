CREATE TABLE public.seller_payout_profiles (
 seller_id uuid PRIMARY KEY REFERENCES public.profiles(id),
 bank_code text NOT NULL CHECK (bank_code IN ('bca','bni','bri','mandiri','cimb','permata','danamon','btn','bsi')),
 account_holder_name text NOT NULL CHECK (char_length(account_holder_name) BETWEEN 2 AND 120),
 account_number_encrypted text NOT NULL,
 account_last4 text NOT NULL CHECK (account_last4 ~ '^[0-9]{4}$'),
 verification_status text NOT NULL DEFAULT 'unverified' CHECK (verification_status IN ('unverified','verified','rejected')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT (seller_id,bank_code,account_holder_name,account_last4,verification_status,created_at,updated_at) ON public.seller_payout_profiles TO authenticated;
GRANT ALL ON public.seller_payout_profiles TO service_role;
ALTER TABLE public.seller_payout_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "seller payout profile read" ON public.seller_payout_profiles FOR SELECT TO authenticated USING (seller_id = auth.uid());
-- Browser writes are intentionally disallowed: encryption and identity checks are server-side.
CREATE TABLE public.seller_payout_profile_audit (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), seller_id uuid NOT NULL REFERENCES public.profiles(id),
 actor_id uuid NOT NULL, action text NOT NULL CHECK (action IN ('created','updated')),
 old_bank_code text, new_bank_code text, old_last4 text, new_last4 text,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.seller_payout_profile_audit TO authenticated;
GRANT ALL ON public.seller_payout_profile_audit TO service_role;
ALTER TABLE public.seller_payout_profile_audit ENABLE ROW LEVEL SECURITY;
CREATE POLICY "seller audit read" ON public.seller_payout_profile_audit FOR SELECT TO authenticated USING (seller_id = auth.uid());
CREATE OR REPLACE FUNCTION public.audit_seller_payout_profile() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$ BEGIN
 INSERT INTO public.seller_payout_profile_audit(seller_id,actor_id,action,old_bank_code,new_bank_code,old_last4,new_last4)
 VALUES (NEW.seller_id,NEW.seller_id,CASE WHEN TG_OP = 'INSERT' THEN 'created' ELSE 'updated' END,
 CASE WHEN TG_OP = 'UPDATE' THEN OLD.bank_code ELSE NULL END, NEW.bank_code,
 CASE WHEN TG_OP = 'UPDATE' THEN OLD.account_last4 ELSE NULL END, NEW.account_last4);
 RETURN NEW;
END $$;
CREATE TRIGGER seller_payout_profile_audit_trigger AFTER INSERT OR UPDATE ON public.seller_payout_profiles FOR EACH ROW EXECUTE FUNCTION public.audit_seller_payout_profile();
CREATE OR REPLACE FUNCTION public.touch_seller_payout_profile() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$ BEGIN NEW.updated_at := now(); RETURN NEW; END $$;
CREATE TRIGGER seller_payout_profile_timestamp BEFORE UPDATE ON public.seller_payout_profiles FOR EACH ROW EXECUTE FUNCTION public.touch_seller_payout_profile();
REVOKE ALL ON FUNCTION public.audit_seller_payout_profile() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.touch_seller_payout_profile() FROM PUBLIC,anon,authenticated;
CREATE TABLE public.withdrawal_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), seller_id uuid NOT NULL REFERENCES public.profiles(id),
 amount bigint NOT NULL CHECK (amount > 0), fee bigint NOT NULL DEFAULT 0 CHECK (fee >= 0),
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','processing','paid','failed','rejected')),
 idempotency_key uuid NOT NULL, provider_reference text UNIQUE, failure_reason text,
 bank_code text NOT NULL, account_last4 text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 approved_at timestamptz, processing_at timestamptz, completed_at timestamptz,
 UNIQUE(seller_id,idempotency_key)
);
GRANT SELECT ON public.withdrawal_requests TO authenticated;
GRANT ALL ON public.withdrawal_requests TO service_role;
ALTER TABLE public.withdrawal_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "seller withdrawals read" ON public.withdrawal_requests FOR SELECT TO authenticated USING (seller_id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE INDEX withdrawal_requests_seller_date ON public.withdrawal_requests(seller_id,created_at DESC);
CREATE OR REPLACE FUNCTION public.request_seller_withdrawal(_seller uuid,_amount bigint,_key uuid) RETURNS public.withdrawal_requests
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE b public.seller_balances; p public.seller_payout_profiles; w public.withdrawal_requests;
BEGIN
 IF _amount <= 0 OR _key IS NULL THEN RAISE EXCEPTION 'Invalid withdrawal request'; END IF;
 SELECT * INTO w FROM public.withdrawal_requests WHERE seller_id=_seller AND idempotency_key=_key;
 IF FOUND THEN IF w.amount <> _amount THEN RAISE EXCEPTION 'Idempotency key used with another amount'; END IF; RETURN w; END IF;
 SELECT * INTO b FROM public.seller_balances WHERE seller_id=_seller FOR UPDATE;
 IF NOT FOUND OR b.available_balance < _amount THEN RAISE EXCEPTION 'Insufficient available seller earnings'; END IF;
 SELECT * INTO p FROM public.seller_payout_profiles WHERE seller_id=_seller AND verification_status='verified';
 IF NOT FOUND THEN RAISE EXCEPTION 'A verified payout account is required'; END IF;
 INSERT INTO public.withdrawal_requests(seller_id,amount,idempotency_key,bank_code,account_last4)
 VALUES (_seller,_amount,_key,p.bank_code,p.account_last4) RETURNING * INTO w;
 UPDATE public.seller_balances SET available_balance=available_balance-_amount,reserved_balance=reserved_balance+_amount,updated_at=now() WHERE seller_id=_seller;
 INSERT INTO public.seller_earnings_ledger(seller_id,type,direction,amount,balance_before,balance_after,reserved_before,reserved_after,reference_id,metadata)
 VALUES (_seller,'RESERVATION','CREDIT',_amount,b.net_earnings,b.net_earnings,b.reserved_balance,b.reserved_balance+_amount,'WD-RES-'||w.id,jsonb_build_object('withdrawal_id',w.id,'from','available','to','reserved'));
 RETURN w;
END $$;
REVOKE ALL ON FUNCTION public.request_seller_withdrawal(uuid,bigint,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.request_seller_withdrawal(uuid,bigint,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.review_seller_withdrawal(_id uuid,_action text,_reason text DEFAULT NULL) RETURNS public.withdrawal_requests
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE w public.withdrawal_requests; b public.seller_balances;
BEGIN
 SELECT * INTO w FROM public.withdrawal_requests WHERE id=_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Withdrawal not found'; END IF;
 IF _action='approve' AND w.status='pending' THEN
   UPDATE public.withdrawal_requests SET status='approved',approved_at=now(),updated_at=now() WHERE id=_id RETURNING * INTO w;
 ELSIF _action IN ('reject','fail') AND ((_action='reject' AND w.status IN ('pending','approved')) OR (_action='fail' AND w.status IN ('approved','processing'))) THEN
   SELECT * INTO b FROM public.seller_balances WHERE seller_id=w.seller_id FOR UPDATE;
   IF b.reserved_balance < w.amount THEN RAISE EXCEPTION 'Insufficient reserved earnings'; END IF;
   UPDATE public.seller_balances SET reserved_balance=reserved_balance-w.amount,available_balance=available_balance+w.amount,updated_at=now() WHERE seller_id=w.seller_id;
   INSERT INTO public.seller_earnings_ledger(seller_id,type,direction,amount,balance_before,balance_after,reserved_before,reserved_after,reference_id,metadata)
   VALUES (w.seller_id,'RELEASE','DEBIT',w.amount,b.net_earnings,b.net_earnings,b.reserved_balance,b.reserved_balance-w.amount,'WD-REL-'||w.id,jsonb_build_object('withdrawal_id',w.id,'from','reserved','to','available'));
   UPDATE public.withdrawal_requests SET status=CASE WHEN _action='reject' THEN 'rejected' ELSE 'failed' END,failure_reason=_reason,completed_at=now(),updated_at=now() WHERE id=_id RETURNING * INTO w;
 ELSE RAISE EXCEPTION 'Invalid withdrawal transition'; END IF;
 RETURN w;
END $$;
REVOKE ALL ON FUNCTION public.review_seller_withdrawal(uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.review_seller_withdrawal(uuid,text,text) TO service_role;