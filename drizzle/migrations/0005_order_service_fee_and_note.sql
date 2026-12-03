ALTER TABLE public.orders
  ADD COLUMN service_fee bigint NOT NULL DEFAULT 0,
  ADD COLUMN note text;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_service_fee_nonnegative CHECK (service_fee >= 0),
  ADD CONSTRAINT orders_note_max_length CHECK (note IS NULL OR char_length(note) <= 500);
COMMENT ON COLUMN public.orders.service_fee IS 'Buyer-paid service fee; excluded from item-based seller earnings and refunds. Platform service fee revenue is SUM(service_fee) WHERE status = PAID.';
COMMENT ON COLUMN public.orders.note IS 'Optional buyer note, maximum 500 characters.';