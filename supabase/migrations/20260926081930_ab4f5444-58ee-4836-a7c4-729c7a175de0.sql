-- ENUMS
CREATE TYPE public.product_type AS ENUM ('PHYSICAL','DIGITAL');
CREATE TYPE public.order_status AS ENUM ('PENDING','PAID','CANCELLED','REFUNDED','FAILED');
CREATE TYPE public.payment_provider AS ENUM ('WALLET','MIDTRANS');
CREATE TYPE public.payment_purpose AS ENUM ('ORDER','WALLET_TOPUP');
CREATE TYPE public.payment_status AS ENUM ('PENDING','PAID','FAILED','EXPIRED','CANCELLED','REFUNDED');
CREATE TYPE public.wallet_tx_type AS ENUM ('TOPUP','PURCHASE','REFUND','ADJUSTMENT');
CREATE TYPE public.wallet_tx_direction AS ENUM ('CREDIT','DEBIT');
CREATE TYPE public.refund_status AS ENUM ('REQUESTED','APPROVED','REJECTED','PROCESSING','COMPLETED');

-- PROFILES
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  full_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own profile" ON public.profiles FOR ALL TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- WALLETS
CREATE TABLE public.wallets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  balance BIGINT NOT NULL DEFAULT 0 CHECK (balance >= 0),
  currency TEXT NOT NULL DEFAULT 'IDR',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.wallets TO authenticated;
GRANT ALL ON public.wallets TO service_role;
ALTER TABLE public.wallets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own wallet read" ON public.wallets FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- WALLET TRANSACTIONS
CREATE TABLE public.wallet_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_id UUID NOT NULL REFERENCES public.wallets(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type public.wallet_tx_type NOT NULL,
  direction public.wallet_tx_direction NOT NULL,
  amount BIGINT NOT NULL CHECK (amount > 0),
  balance_before BIGINT NOT NULL,
  balance_after BIGINT NOT NULL,
  reference_id TEXT NOT NULL UNIQUE,
  order_id UUID,
  payment_id UUID,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.wallet_transactions TO authenticated;
GRANT ALL ON public.wallet_transactions TO service_role;
ALTER TABLE public.wallet_transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own wallet tx read" ON public.wallet_transactions FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- PRODUCTS
CREATE TABLE public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  price BIGINT NOT NULL CHECK (price >= 0),
  product_type public.product_type NOT NULL DEFAULT 'PHYSICAL',
  is_refundable BOOLEAN NOT NULL DEFAULT true,
  stock INTEGER NOT NULL DEFAULT 100,
  image_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.products TO anon, authenticated;
GRANT ALL ON public.products TO service_role;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "products public read" ON public.products FOR SELECT TO anon, authenticated USING (is_active = true);

-- CART
CREATE TABLE public.cart_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, product_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cart_items TO authenticated;
GRANT ALL ON public.cart_items TO service_role;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own cart" ON public.cart_items FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ORDERS
CREATE TABLE public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status public.order_status NOT NULL DEFAULT 'PENDING',
  total_amount BIGINT NOT NULL CHECK (total_amount >= 0),
  payment_method public.payment_provider,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.orders TO authenticated;
GRANT ALL ON public.orders TO service_role;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own orders read" ON public.orders FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- ORDER ITEMS
CREATE TABLE public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  product_type public.product_type NOT NULL,
  is_refundable BOOLEAN NOT NULL DEFAULT true,
  unit_price BIGINT NOT NULL CHECK (unit_price >= 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  line_total BIGINT NOT NULL CHECK (line_total >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.order_items TO authenticated;
GRANT ALL ON public.order_items TO service_role;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own order items read" ON public.order_items FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.user_id = auth.uid()));

-- PAYMENTS
CREATE TABLE public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_reference TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  order_id UUID REFERENCES public.orders(id) ON DELETE CASCADE,
  purpose public.payment_purpose NOT NULL,
  provider public.payment_provider NOT NULL,
  amount BIGINT NOT NULL CHECK (amount > 0),
  status public.payment_status NOT NULL DEFAULT 'PENDING',
  snap_token TEXT,
  redirect_url TEXT,
  midtrans_transaction_id TEXT,
  midtrans_payment_type TEXT,
  raw_notification JSONB,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.payments TO authenticated;
GRANT ALL ON public.payments TO service_role;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own payments read" ON public.payments FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- NOTIFICATION LOG (idempotency)
CREATE TABLE public.payment_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_reference TEXT NOT NULL,
  notification_key TEXT NOT NULL UNIQUE,
  transaction_status TEXT,
  payload JSONB NOT NULL,
  processed BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT ALL ON public.payment_notifications TO service_role;
ALTER TABLE public.payment_notifications ENABLE ROW LEVEL SECURITY;

-- REFUNDS
CREATE TABLE public.refunds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  refund_reference TEXT NOT NULL UNIQUE,
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount BIGINT NOT NULL CHECK (amount > 0),
  reason TEXT,
  status public.refund_status NOT NULL DEFAULT 'REQUESTED',
  rejection_reason TEXT,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  processed_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX refunds_one_active_per_order ON public.refunds(order_id)
  WHERE status IN ('REQUESTED','APPROVED','PROCESSING','COMPLETED');
GRANT SELECT ON public.refunds TO authenticated;
GRANT ALL ON public.refunds TO service_role;
ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own refunds read" ON public.refunds FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- HELPERS
CREATE OR REPLACE FUNCTION public.ensure_user_setup(_user_id UUID, _email TEXT DEFAULT NULL, _name TEXT DEFAULT NULL)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _wallet_id UUID;
BEGIN
  INSERT INTO public.profiles(id, email, full_name) VALUES (_user_id, _email, _name)
    ON CONFLICT (id) DO UPDATE SET email = COALESCE(public.profiles.email, EXCLUDED.email);
  INSERT INTO public.wallets(user_id) VALUES (_user_id) ON CONFLICT (user_id) DO NOTHING;
  SELECT id INTO _wallet_id FROM public.wallets WHERE user_id = _user_id;
  RETURN _wallet_id;
END; $$;
GRANT EXECUTE ON FUNCTION public.ensure_user_setup(UUID, TEXT, TEXT) TO authenticated, service_role;

-- credit wallet (topup / refund), idempotent by reference
CREATE OR REPLACE FUNCTION public.wallet_credit(
  _user_id UUID, _amount BIGINT, _type public.wallet_tx_type, _reference TEXT,
  _order_id UUID DEFAULT NULL, _payment_id UUID DEFAULT NULL, _description TEXT DEFAULT NULL)
RETURNS public.wallet_transactions LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _w public.wallets; _tx public.wallet_transactions;
BEGIN
  IF _amount <= 0 THEN RAISE EXCEPTION 'Amount must be positive'; END IF;
  SELECT * INTO _tx FROM public.wallet_transactions WHERE reference_id = _reference;
  IF FOUND THEN RETURN _tx; END IF;
  PERFORM public.ensure_user_setup(_user_id);
  SELECT * INTO _w FROM public.wallets WHERE user_id = _user_id FOR UPDATE;
  UPDATE public.wallets SET balance = balance + _amount, updated_at = now() WHERE id = _w.id;
  INSERT INTO public.wallet_transactions(wallet_id, user_id, type, direction, amount, balance_before, balance_after, reference_id, order_id, payment_id, description)
  VALUES (_w.id, _user_id, _type, 'CREDIT', _amount, _w.balance, _w.balance + _amount, _reference, _order_id, _payment_id, _description)
  RETURNING * INTO _tx;
  RETURN _tx;
END; $$;
GRANT EXECUTE ON FUNCTION public.wallet_credit(UUID, BIGINT, public.wallet_tx_type, TEXT, UUID, UUID, TEXT) TO service_role;

-- pay an order using wallet balance, atomically
CREATE OR REPLACE FUNCTION public.wallet_pay_order(_user_id UUID, _order_id UUID)
RETURNS public.orders LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _o public.orders; _w public.wallets; _ref TEXT; _payment_id UUID;
BEGIN
  SELECT * INTO _o FROM public.orders WHERE id = _order_id AND user_id = _user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found'; END IF;
  IF _o.status <> 'PENDING' THEN RAISE EXCEPTION 'Order is not payable (status %)', _o.status; END IF;
  PERFORM public.ensure_user_setup(_user_id);
  SELECT * INTO _w FROM public.wallets WHERE user_id = _user_id FOR UPDATE;
  IF _w.balance < _o.total_amount THEN RAISE EXCEPTION 'Insufficient wallet balance'; END IF;
  _ref := 'WLT-' || _o.order_number;
  INSERT INTO public.payments(payment_reference, user_id, order_id, purpose, provider, amount, status, paid_at)
  VALUES (_ref, _user_id, _o.id, 'ORDER', 'WALLET', _o.total_amount, 'PAID', now())
  RETURNING id INTO _payment_id;
  UPDATE public.wallets SET balance = balance - _o.total_amount, updated_at = now() WHERE id = _w.id;
  INSERT INTO public.wallet_transactions(wallet_id, user_id, type, direction, amount, balance_before, balance_after, reference_id, order_id, payment_id, description)
  VALUES (_w.id, _user_id, 'PURCHASE', 'DEBIT', _o.total_amount, _w.balance, _w.balance - _o.total_amount, _ref, _o.id, _payment_id, 'Payment for order ' || _o.order_number);
  UPDATE public.orders SET status = 'PAID', payment_method = 'WALLET', paid_at = now(), updated_at = now()
  WHERE id = _o.id RETURNING * INTO _o;
  RETURN _o;
END; $$;
GRANT EXECUTE ON FUNCTION public.wallet_pay_order(UUID, UUID) TO service_role;

-- complete a refund: credit wallet + mark order refunded
CREATE OR REPLACE FUNCTION public.complete_refund(_refund_id UUID)
RETURNS public.refunds LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _r public.refunds; _o public.orders;
BEGIN
  SELECT * INTO _r FROM public.refunds WHERE id = _refund_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Refund not found'; END IF;
  IF _r.status = 'COMPLETED' THEN RETURN _r; END IF;
  IF _r.status NOT IN ('APPROVED','PROCESSING') THEN RAISE EXCEPTION 'Refund is not approved'; END IF;
  SELECT * INTO _o FROM public.orders WHERE id = _r.order_id FOR UPDATE;
  IF _o.status <> 'PAID' THEN RAISE EXCEPTION 'Order is not in a refundable state'; END IF;
  PERFORM public.wallet_credit(_r.user_id, _r.amount, 'REFUND', 'RFN-' || _r.refund_reference, _r.order_id, NULL,
    'Refund for order ' || _o.order_number);
  UPDATE public.orders SET status = 'REFUNDED', updated_at = now() WHERE id = _o.id;
  UPDATE public.refunds SET status = 'COMPLETED', completed_at = now(), processed_at = COALESCE(processed_at, now())
  WHERE id = _r.id RETURNING * INTO _r;
  RETURN _r;
END; $$;
GRANT EXECUTE ON FUNCTION public.complete_refund(UUID) TO service_role;

-- SEED PRODUCTS
INSERT INTO public.products (name, description, price, product_type, is_refundable, stock) VALUES
('Mechanical Keyboard K2', 'Hot-swappable 75% mechanical keyboard with PBT keycaps.', 1250000, 'PHYSICAL', true, 25),
('Noise Cancelling Headphones', 'Over-ear ANC headphones, 40h battery life.', 2450000, 'PHYSICAL', true, 12),
('Canvas Tote Bag', 'Heavy cotton canvas tote, printed locally.', 75000, 'PHYSICAL', true, 200),
('Ceramic Coffee Mug', 'Handmade 350ml stoneware mug.', 100000, 'PHYSICAL', true, 150),
('Lightroom Preset Pack', 'Instant download: 30 cinematic presets.', 150000, 'DIGITAL', false, 9999),
('Indie Game License Key', 'Digital key delivered instantly. Non-refundable.', 320000, 'DIGITAL', false, 9999),
('E-Book: Building Marketplaces', 'PDF + EPUB bundle, 240 pages.', 95000, 'DIGITAL', true, 9999);