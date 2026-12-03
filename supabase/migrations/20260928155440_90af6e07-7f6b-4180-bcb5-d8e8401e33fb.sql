ALTER TABLE public.products ADD COLUMN seller_id uuid REFERENCES public.profiles(id);
ALTER TABLE public.products ALTER COLUMN seller_id SET DEFAULT auth.uid();
CREATE INDEX products_seller_id_idx ON public.products(seller_id);
GRANT INSERT (name, description, price, product_type, is_refundable, stock, image_url, is_active) ON public.products TO authenticated;
GRANT UPDATE (name, description, price, product_type, is_refundable, stock, image_url, is_active) ON public.products TO authenticated;
CREATE POLICY "seller own products read" ON public.products FOR SELECT TO authenticated USING (seller_id = auth.uid());
CREATE POLICY "seller own products create" ON public.products FOR INSERT TO authenticated WITH CHECK (seller_id = auth.uid());
CREATE POLICY "seller own products edit" ON public.products FOR UPDATE TO authenticated USING (seller_id = auth.uid()) WITH CHECK (seller_id = auth.uid());
CREATE OR REPLACE FUNCTION public.guard_product_seller() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$ BEGIN
 IF TG_OP = 'UPDATE' AND NEW.seller_id IS DISTINCT FROM OLD.seller_id THEN RAISE EXCEPTION 'Product seller cannot change'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_product_seller BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION public.guard_product_seller();

ALTER TABLE public.order_items ADD COLUMN seller_id uuid REFERENCES public.profiles(id);
CREATE INDEX order_items_seller_idx ON public.order_items(seller_id);
CREATE OR REPLACE FUNCTION public.snapshot_order_item_seller() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$ BEGIN
 SELECT seller_id INTO NEW.seller_id FROM public.products WHERE id = NEW.product_id;
 RETURN NEW;
END $$;
CREATE TRIGGER snapshot_order_item_seller BEFORE INSERT ON public.order_items FOR EACH ROW EXECUTE FUNCTION public.snapshot_order_item_seller();

CREATE TABLE public.seller_fee_settings (
 id boolean PRIMARY KEY DEFAULT true CHECK (id), fee_bps integer CHECK (fee_bps BETWEEN 0 AND 10000),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.seller_fee_settings TO service_role;
ALTER TABLE public.seller_fee_settings ENABLE ROW LEVEL SECURITY;
-- No client policies: only trusted operators can configure the fee.

CREATE TABLE public.seller_balances (
 seller_id uuid PRIMARY KEY REFERENCES public.profiles(id), currency text NOT NULL DEFAULT 'IDR' CHECK (currency = 'IDR'),
 gross_sales bigint NOT NULL DEFAULT 0 CHECK (gross_sales >= 0),
 net_earnings bigint NOT NULL DEFAULT 0 CHECK (net_earnings >= 0),
 reserved_balance bigint NOT NULL DEFAULT 0 CHECK (reserved_balance >= 0),
 available_balance bigint NOT NULL DEFAULT 0 CHECK (available_balance >= 0),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT seller_balance_partition CHECK (net_earnings = reserved_balance + available_balance)
);
GRANT SELECT ON public.seller_balances TO authenticated;
GRANT ALL ON public.seller_balances TO service_role;
ALTER TABLE public.seller_balances ENABLE ROW LEVEL SECURITY;
CREATE POLICY "seller own balance" ON public.seller_balances FOR SELECT TO authenticated USING (seller_id = auth.uid());

CREATE TYPE public.seller_earning_type AS ENUM ('SALE','PLATFORM_FEE','REFUND','ADJUSTMENT','RESERVATION','RELEASE','WITHDRAWAL_DEBIT');
CREATE TABLE public.seller_earnings_ledger (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), seller_id uuid NOT NULL REFERENCES public.profiles(id),
 type public.seller_earning_type NOT NULL, direction public.wallet_tx_direction NOT NULL,
 amount bigint NOT NULL CHECK (amount > 0), currency text NOT NULL DEFAULT 'IDR' CHECK (currency = 'IDR'),
 balance_before bigint NOT NULL CHECK (balance_before >= 0), balance_after bigint NOT NULL CHECK (balance_after >= 0),
 reserved_before bigint NOT NULL CHECK (reserved_before >= 0), reserved_after bigint NOT NULL CHECK (reserved_after >= 0),
 reference_id text NOT NULL UNIQUE, order_id uuid REFERENCES public.orders(id),
 order_item_id uuid REFERENCES public.order_items(id), product_id uuid REFERENCES public.products(id),
 payment_id uuid REFERENCES public.payments(id), refund_id uuid REFERENCES public.refunds(id),
 metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.seller_earnings_ledger TO authenticated;
GRANT ALL ON public.seller_earnings_ledger TO service_role;
ALTER TABLE public.seller_earnings_ledger ENABLE ROW LEVEL SECURITY;
CREATE POLICY "seller own ledger" ON public.seller_earnings_ledger FOR SELECT TO authenticated USING (seller_id = auth.uid());
CREATE INDEX seller_earnings_history_idx ON public.seller_earnings_ledger(seller_id, created_at DESC);

-- The ledger is immutable even to service callers. Trusted settlement functions only insert.
CREATE OR REPLACE FUNCTION public.guard_seller_ledger() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$ BEGIN RAISE EXCEPTION 'Seller earnings history is immutable'; END $$;
CREATE TRIGGER seller_ledger_immutable BEFORE UPDATE OR DELETE ON public.seller_earnings_ledger FOR EACH ROW EXECUTE FUNCTION public.guard_seller_ledger();

CREATE OR REPLACE FUNCTION public.record_seller_movement(_seller uuid, _type public.seller_earning_type, _direction public.wallet_tx_direction, _amount bigint, _reference text, _order uuid, _item uuid, _product uuid, _payment uuid, _refund uuid, _metadata jsonb DEFAULT '{}'::jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE b public.seller_balances; delta bigint;
BEGIN
 IF _amount <= 0 THEN RETURN; END IF;
 INSERT INTO public.seller_balances(seller_id) VALUES (_seller) ON CONFLICT (seller_id) DO NOTHING;
 SELECT * INTO b FROM public.seller_balances WHERE seller_id = _seller FOR UPDATE;
 IF EXISTS (SELECT 1 FROM public.seller_earnings_ledger WHERE reference_id = _reference) THEN RETURN; END IF;
 delta := CASE WHEN _direction = 'CREDIT' THEN _amount ELSE -_amount END;
 IF b.net_earnings + delta < 0 OR b.reserved_balance + delta < 0 THEN RAISE EXCEPTION 'Seller earnings underflow'; END IF;
 UPDATE public.seller_balances SET net_earnings = net_earnings + delta, reserved_balance = reserved_balance + delta,
 gross_sales = gross_sales + CASE WHEN _type = 'SALE' THEN _amount ELSE 0 END, updated_at = now()
 WHERE seller_id = _seller;
 INSERT INTO public.seller_earnings_ledger(seller_id,type,direction,amount,balance_before,balance_after,reserved_before,reserved_after,reference_id,order_id,order_item_id,product_id,payment_id,refund_id,metadata)
 VALUES (_seller,_type,_direction,_amount,b.net_earnings,b.net_earnings+delta,b.reserved_balance,b.reserved_balance+delta,_reference,_order,_item,_product,_payment,_refund,_metadata);
END $$;
REVOKE ALL ON FUNCTION public.record_seller_movement(uuid,public.seller_earning_type,public.wallet_tx_direction,bigint,text,uuid,uuid,uuid,uuid,uuid,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_seller_movement(uuid,public.seller_earning_type,public.wallet_tx_direction,bigint,text,uuid,uuid,uuid,uuid,uuid,jsonb) TO service_role;

-- The status transition is the sole accounting integration point. It executes in the same
-- transaction as the existing buyer payment/refund functions, without changing those functions.
CREATE OR REPLACE FUNCTION public.account_paid_order() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE line public.order_items; payment uuid; rate integer; fee bigint;
BEGIN
 SELECT id INTO payment FROM public.payments WHERE order_id = NEW.id AND purpose = 'ORDER' AND status = 'PAID' ORDER BY paid_at DESC LIMIT 1;
 IF payment IS NULL THEN RAISE EXCEPTION 'Paid order has no paid payment'; END IF;
 SELECT fee_bps INTO rate FROM public.seller_fee_settings WHERE id = true;
 FOR line IN SELECT * FROM public.order_items WHERE order_id = NEW.id AND seller_id IS NOT NULL ORDER BY id LOOP
   fee := (line.line_total * COALESCE(rate,0)) / 10000;
   PERFORM public.record_seller_movement(line.seller_id,'SALE','CREDIT',line.line_total,'SALE-'||line.id,NEW.id,line.id,line.product_id,payment,NULL,jsonb_build_object('fee_bps',rate,'hold','pending_release_policy'));
   PERFORM public.record_seller_movement(line.seller_id,'PLATFORM_FEE','DEBIT',fee,'FEE-'||line.id,NEW.id,line.id,line.product_id,payment,NULL,jsonb_build_object('fee_bps',rate));
 END LOOP;
 RETURN NEW;
END $$;
CREATE TRIGGER account_paid_order AFTER UPDATE OF status ON public.orders FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status AND NEW.status = 'PAID') EXECUTE FUNCTION public.account_paid_order();

CREATE OR REPLACE FUNCTION public.account_completed_refund() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE line public.order_items; sale_fee bigint; sale_payment uuid;
BEGIN
 FOR line IN SELECT * FROM public.order_items WHERE order_id = NEW.order_id AND seller_id IS NOT NULL AND is_refundable = true ORDER BY id LOOP
   SELECT l.amount INTO sale_fee FROM public.seller_earnings_ledger l WHERE l.reference_id = 'FEE-'||line.id AND l.type = 'PLATFORM_FEE';
   SELECT l.payment_id INTO sale_payment FROM public.seller_earnings_ledger l WHERE l.reference_id = 'SALE-'||line.id AND l.type = 'SALE';
   IF sale_payment IS NULL THEN CONTINUE; END IF;
   PERFORM public.record_seller_movement(line.seller_id,'PLATFORM_FEE','CREDIT',COALESCE(sale_fee,0),'FEE-REV-'||NEW.id||'-'||line.id,NEW.order_id,line.id,line.product_id,sale_payment,NEW.id,jsonb_build_object('reversal',true));
   PERFORM public.record_seller_movement(line.seller_id,'REFUND','DEBIT',line.line_total,'REFUND-'||NEW.id||'-'||line.id,NEW.order_id,line.id,line.product_id,sale_payment,NEW.id,'{}'::jsonb);
 END LOOP;
 RETURN NEW;
END $$;
CREATE TRIGGER account_completed_refund AFTER UPDATE OF status ON public.refunds FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status AND NEW.status = 'COMPLETED') EXECUTE FUNCTION public.account_completed_refund();