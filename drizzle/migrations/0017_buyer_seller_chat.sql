CREATE TABLE public.conversations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 product_id uuid NOT NULL REFERENCES public.products(id),
 buyer_id uuid NOT NULL REFERENCES public.profiles(id),
 seller_id uuid NOT NULL REFERENCES public.profiles(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 last_message_at timestamptz NOT NULL DEFAULT now(),
 CHECK (buyer_id <> seller_id), UNIQUE(product_id,buyer_id)
);
GRANT SELECT ON public.conversations TO authenticated;
GRANT ALL ON public.conversations TO service_role;
REVOKE ALL ON public.conversations FROM anon;
REVOKE INSERT,UPDATE,DELETE ON public.conversations FROM authenticated;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
CREATE POLICY conversations_participant_read ON public.conversations FOR SELECT TO authenticated USING ((select auth.uid()) = buyer_id OR (select auth.uid()) = seller_id);
CREATE TABLE public.messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 conversation_id uuid NOT NULL REFERENCES public.conversations(id),
 sender_id uuid NOT NULL REFERENCES public.profiles(id),
 body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 500),
 created_at timestamptz NOT NULL DEFAULT now(), read_at timestamptz
);
GRANT SELECT ON public.messages TO authenticated;
GRANT ALL ON public.messages TO service_role;
REVOKE ALL ON public.messages FROM anon;
REVOKE INSERT,UPDATE,DELETE ON public.messages FROM authenticated;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY messages_participant_read ON public.messages FOR SELECT TO authenticated USING (conversation_id IN (SELECT id FROM public.conversations WHERE buyer_id=(select auth.uid()) OR seller_id=(select auth.uid())));
CREATE TABLE public.message_reports (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 conversation_id uuid NOT NULL REFERENCES public.conversations(id),
 reporter_id uuid NOT NULL REFERENCES public.profiles(id),
 reason text NOT NULL CHECK (reason IN ('penipuan','bahasa_kasar','spam','lainnya')),
 note text CHECK (note IS NULL OR char_length(note)<=500),
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(conversation_id,reporter_id)
);
GRANT ALL ON public.message_reports TO service_role;
REVOKE ALL ON public.message_reports FROM anon,authenticated;
ALTER TABLE public.message_reports ENABLE ROW LEVEL SECURITY;
CREATE INDEX messages_conversation_created_idx ON public.messages(conversation_id,created_at);
CREATE INDEX messages_sender_created_idx ON public.messages(sender_id,created_at);
CREATE INDEX conversations_buyer_idx ON public.conversations(buyer_id,last_message_at DESC);
CREATE INDEX conversations_seller_idx ON public.conversations(seller_id,last_message_at DESC);
CREATE INDEX conversations_product_idx ON public.conversations(product_id);
CREATE INDEX message_reports_reporter_idx ON public.message_reports(reporter_id);
CREATE FUNCTION public.guard_chat_history() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Riwayat chat tidak boleh dihapus.'; END IF;
 IF (to_jsonb(NEW)-'read_at') IS DISTINCT FROM (to_jsonb(OLD)-'read_at') THEN
  RAISE EXCEPTION 'Hanya tanda dibaca yang boleh diubah.';
 END IF;
 RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.guard_chat_history() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.guard_chat_history() TO service_role;
CREATE TRIGGER messages_history_guard BEFORE UPDATE OR DELETE ON public.messages FOR EACH ROW EXECUTE FUNCTION public.guard_chat_history();
CREATE TRIGGER conversations_history_guard BEFORE DELETE ON public.conversations FOR EACH ROW EXECUTE FUNCTION public.guard_chat_history();
CREATE TRIGGER message_reports_history_guard BEFORE DELETE ON public.message_reports FOR EACH ROW EXECUTE FUNCTION public.guard_chat_history();
CREATE FUNCTION public.send_chat_message(_caller uuid,_conversation uuid,_body text) RETURNS public.messages LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE result public.messages; sent bigint; checked_at timestamptz;
BEGIN
 PERFORM 1 FROM public.profiles WHERE id=_caller FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Profil tidak ditemukan.'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.conversations WHERE id=_conversation AND (_caller=buyer_id OR _caller=seller_id)) THEN
  RAISE EXCEPTION 'Percakapan tidak ditemukan.';
 END IF;
 _body:=btrim(_body);
 IF _body IS NULL OR char_length(_body) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Pesan harus berisi 1 sampai 500 karakter.'; END IF;
 checked_at:=clock_timestamp();
 SELECT count(*) INTO sent FROM public.messages WHERE sender_id=_caller AND created_at>checked_at-interval '60 seconds';
 IF sent>=20 THEN RAISE EXCEPTION 'Maksimal 20 pesan per menit. Coba lagi nanti.'; END IF;
 INSERT INTO public.messages(conversation_id,sender_id,body,created_at) VALUES(_conversation,_caller,_body,checked_at) RETURNING * INTO result;
 UPDATE public.conversations SET last_message_at=greatest(last_message_at,checked_at) WHERE id=_conversation;
 RETURN result;
END $$;
REVOKE EXECUTE ON FUNCTION public.send_chat_message(uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.send_chat_message(uuid,uuid,text) TO service_role;