CREATE OR REPLACE FUNCTION public.admin_payout_action(_id uuid,_action text,_reference text DEFAULT NULL) RETURNS public.withdrawal_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE w public.withdrawal_requests; BEGIN
 IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Administrator access required'; END IF;
 IF _action IN ('approve','reject') THEN w:=public.review_seller_withdrawal(_id,_action,NULL);
 ELSIF _action='paid' THEN
 IF length(trim(COALESCE(_reference,'')))<3 OR length(_reference)>120 THEN RAISE EXCEPTION 'Transfer reference required'; END IF;
 SELECT * INTO w FROM public.withdrawal_requests WHERE id=_id FOR UPDATE;
 IF NOT FOUND OR w.status<>'approved' THEN RAISE EXCEPTION 'Only approved requests can be manually settled'; END IF;
 w:=public.finalize_seller_withdrawal(_id,_reference,'manual');
 UPDATE public.withdrawal_requests SET transfer_note=_reference WHERE id=_id;
 ELSE RAISE EXCEPTION 'Invalid action'; END IF;
 INSERT INTO public.payout_admin_audit(actor_id,action,seller_id,withdrawal_id,detail) VALUES (auth.uid(),_action,w.seller_id,w.id,jsonb_build_object('reference',_reference));
 RETURN w;
END $$;
REVOKE ALL ON FUNCTION public.admin_payout_action(uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_payout_action(uuid,text,text) TO authenticated;
CREATE OR REPLACE FUNCTION public.admin_verify_payout_profile(_seller uuid,_status text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE prior text; BEGIN
 IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Administrator access required'; END IF;
 IF _status NOT IN ('verified','rejected') THEN RAISE EXCEPTION 'Invalid status'; END IF;
 SELECT verification_status INTO prior FROM public.seller_payout_profiles WHERE seller_id=_seller FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Payout account not found'; END IF;
 IF prior=_status THEN RETURN; END IF;
 UPDATE public.seller_payout_profiles SET verification_status=_status WHERE seller_id=_seller;
 INSERT INTO public.payout_admin_audit(actor_id,action,seller_id,detail) VALUES (auth.uid(),'account_'||_status,_seller,jsonb_build_object('previous',prior));
END $$;
REVOKE ALL ON FUNCTION public.admin_verify_payout_profile(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_verify_payout_profile(uuid,text) TO authenticated;
CREATE OR REPLACE FUNCTION public.admin_reveal_payout_account(_withdrawal uuid) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE w public.withdrawal_requests; encrypted text; BEGIN
 IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Administrator access required'; END IF;
 SELECT * INTO w FROM public.withdrawal_requests WHERE id=_withdrawal;
 IF NOT FOUND OR w.status NOT IN ('approved','processing') THEN RAISE EXCEPTION 'Account reveal requires approved request'; END IF;
 SELECT account_number_encrypted INTO encrypted FROM public.seller_payout_profiles WHERE seller_id=w.seller_id AND bank_code=w.bank_code AND account_last4=w.account_last4;
 IF encrypted IS NULL THEN RAISE EXCEPTION 'Account mismatch'; END IF;
 INSERT INTO public.payout_admin_audit(actor_id,action,seller_id,withdrawal_id) VALUES (auth.uid(),'account_revealed',w.seller_id,w.id);
 RETURN encrypted;
END $$;
REVOKE ALL ON FUNCTION public.admin_reveal_payout_account(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_reveal_payout_account(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.admin_close_order_dispute(_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE d public.order_disputes; BEGIN
 IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Administrator access required'; END IF;
 SELECT * INTO d FROM public.order_disputes WHERE id=_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Dispute not found'; END IF;
 IF d.status='closed' THEN RETURN; END IF;
 UPDATE public.order_disputes SET status='closed',closed_at=now() WHERE id=_id;
 INSERT INTO public.payout_admin_audit(actor_id,action,detail) VALUES (auth.uid(),'dispute_closed',jsonb_build_object('dispute_id',_id,'order_id',d.order_id));
END $$;
REVOKE ALL ON FUNCTION public.admin_close_order_dispute(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_close_order_dispute(uuid) TO authenticated;
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
CREATE OR REPLACE FUNCTION public.release_all_matured_earnings() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE seller record; total integer:=0; BEGIN
 FOR seller IN SELECT DISTINCT i.seller_id FROM public.order_items i JOIN public.orders o ON o.id=i.order_id WHERE i.seller_id IS NOT NULL AND o.completed_at IS NOT NULL AND o.status='PAID' LOOP
 total:=total+public.release_matured_earnings(seller.seller_id);
 END LOOP;
 RETURN total;
END $$;
REVOKE ALL ON FUNCTION public.release_all_matured_earnings() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.release_all_matured_earnings() TO service_role;
SELECT cron.schedule('release-matured-seller-earnings','0 * * * *','SELECT public.release_all_matured_earnings()');