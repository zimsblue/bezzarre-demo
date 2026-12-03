CREATE OR REPLACE FUNCTION public.admin_claim_iris_payout(_id uuid) RETURNS public.withdrawal_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE w public.withdrawal_requests; BEGIN
 IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Administrator access required'; END IF;
 SELECT * INTO w FROM public.withdrawal_requests WHERE id=_id FOR UPDATE;
 IF NOT FOUND OR w.status<>'approved' OR w.provider_reference IS NOT NULL THEN RAISE EXCEPTION 'Request is not available for Iris dispatch'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.seller_payout_profiles p WHERE p.seller_id=w.seller_id AND p.bank_code=w.bank_code AND p.account_last4=w.account_last4 AND p.verification_status='verified') THEN RAISE EXCEPTION 'Verified account mismatch'; END IF;
 UPDATE public.withdrawal_requests SET status='processing',payout_channel='iris_sandbox',processing_at=now(),updated_at=now() WHERE id=_id RETURNING * INTO w;
 INSERT INTO public.payout_admin_audit(actor_id,action,seller_id,withdrawal_id) VALUES (auth.uid(),'iris_dispatch_claimed',w.seller_id,w.id);
 RETURN w;
END $$;
REVOKE ALL ON FUNCTION public.admin_claim_iris_payout(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_claim_iris_payout(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.admin_attach_iris_reference(_id uuid,_reference text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE w public.withdrawal_requests; BEGIN
 IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Administrator access required'; END IF;
 SELECT * INTO w FROM public.withdrawal_requests WHERE id=_id FOR UPDATE;
 IF NOT FOUND OR w.status<>'processing' OR w.payout_channel<>'iris_sandbox' OR w.provider_reference IS NOT NULL OR length(trim(COALESCE(_reference,'')))<3 THEN RAISE EXCEPTION 'Invalid Iris reference attachment'; END IF;
 UPDATE public.withdrawal_requests SET provider_reference=_reference,updated_at=now() WHERE id=_id;
 INSERT INTO public.payout_admin_audit(actor_id,action,seller_id,withdrawal_id,detail) VALUES (auth.uid(),'iris_reference_attached',w.seller_id,w.id,jsonb_build_object('reference',_reference));
END $$;
REVOKE ALL ON FUNCTION public.admin_attach_iris_reference(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_attach_iris_reference(uuid,text) TO authenticated;
CREATE UNIQUE INDEX IF NOT EXISTS withdrawal_provider_reference_unique ON public.withdrawal_requests(provider_reference) WHERE provider_reference IS NOT NULL;