-- Additive, session-scoped album delivery. No historical payments or balances are changed.
CREATE TABLE public.album_delivery_sessions (
  id text PRIMARY KEY,
  user_id uuid NOT NULL,
  catalog_album_id text NOT NULL,
  selection jsonb NOT NULL,
  selection_hash text NOT NULL,
  reference_path text NOT NULL,
  reference_hash text NOT NULL,
  presentation jsonb NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'unpaid',
  payment_id text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX album_delivery_sessions_owner_idx ON public.album_delivery_sessions(user_id, created_at DESC);
GRANT SELECT ON public.album_delivery_sessions TO authenticated;
GRANT ALL ON public.album_delivery_sessions TO service_role;
ALTER TABLE public.album_delivery_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY album_delivery_owner_read ON public.album_delivery_sessions FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.album_delivery_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id text NOT NULL UNIQUE REFERENCES public.album_delivery_sessions(id),
  payment_id text UNIQUE,
  response jsonb,
  status text NOT NULL DEFAULT 'creating',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.album_delivery_attempts TO service_role;
ALTER TABLE public.album_delivery_attempts ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.album_delivery_photos (
  session_id text NOT NULL REFERENCES public.album_delivery_sessions(id),
  scene_id text NOT NULL,
  ordinal integer NOT NULL,
  state text NOT NULL DEFAULT 'ready',
  attempt_id uuid,
  storage_path text,
  metadata jsonb NOT NULL DEFAULT '{}',
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(session_id, scene_id),
  UNIQUE(session_id, ordinal)
);
GRANT SELECT ON public.album_delivery_photos TO authenticated;
GRANT ALL ON public.album_delivery_photos TO service_role;
ALTER TABLE public.album_delivery_photos ENABLE ROW LEVEL SECURITY;
CREATE POLICY album_delivery_photo_owner_read ON public.album_delivery_photos FOR SELECT TO authenticated USING (session_id IN (SELECT id FROM public.album_delivery_sessions WHERE user_id = (select auth.uid())));

CREATE FUNCTION public.album_delivery_create(p_user uuid, p_id text, p_catalog text, p_selection jsonb, p_selection_hash text, p_reference_path text, p_reference_hash text, p_presentation jsonb)
RETURNS jsonb LANGUAGE plpgsql SET search_path = public AS $$
DECLARE s public.album_delivery_sessions; n integer;
BEGIN
  IF p_id !~ '^alb_[a-zA-Z0-9_-]{1,100}$' OR p_reference_path NOT LIKE 'users/' || p_user::text || '/studio-albums/' || p_id || '/%' OR p_reference_path LIKE '%..%' OR length(p_reference_hash) <> 64 OR length(p_selection_hash) <> 64 THEN RAISE EXCEPTION 'invalid_album_identity'; END IF;
  IF jsonb_typeof(p_selection) <> 'array' OR jsonb_array_length(p_selection) <> 15 THEN RAISE EXCEPTION 'exactly_15_references_required'; END IF;
  SELECT count(DISTINCT x->>'id') INTO n FROM jsonb_array_elements(p_selection) x WHERE length(x->>'id') BETWEEN 1 AND 180;
  IF n <> 15 THEN RAISE EXCEPTION 'distinct_references_required'; END IF;
  INSERT INTO public.album_delivery_sessions(id,user_id,catalog_album_id,selection,selection_hash,reference_path,reference_hash,presentation)
  VALUES(p_id,p_user,p_catalog,p_selection,p_selection_hash,p_reference_path,p_reference_hash,coalesce(p_presentation,'{}')) ON CONFLICT(id) DO NOTHING;
  SELECT * INTO s FROM public.album_delivery_sessions WHERE id=p_id FOR UPDATE;
  IF s.user_id <> p_user OR s.catalog_album_id <> p_catalog OR s.selection_hash <> p_selection_hash OR s.reference_hash <> p_reference_hash OR s.selection <> p_selection OR s.reference_path <> p_reference_path THEN RAISE EXCEPTION 'album_session_identity_conflict'; END IF;
  INSERT INTO public.album_delivery_photos(session_id,scene_id,ordinal) SELECT p_id,x->>'id',i::integer FROM jsonb_array_elements(p_selection) WITH ORDINALITY AS e(x,i) ON CONFLICT DO NOTHING;
  RETURN to_jsonb(s);
END $$;

CREATE FUNCTION public.album_delivery_checkout(p_user uuid,p_session text)
RETURNS jsonb LANGUAGE plpgsql SET search_path = public AS $$
DECLARE s public.album_delivery_sessions; a public.album_delivery_attempts; fresh boolean;
BEGIN
  SELECT * INTO s FROM public.album_delivery_sessions WHERE id=p_session AND user_id=p_user FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'album_session_not_found'; END IF;
  IF s.status <> 'unpaid' THEN RAISE EXCEPTION 'album_already_paid_or_withdrawn'; END IF;
  INSERT INTO public.album_delivery_attempts(session_id) VALUES(p_session) ON CONFLICT DO NOTHING RETURNING * INTO a;
  fresh := FOUND;
  IF NOT fresh THEN SELECT * INTO a FROM public.album_delivery_attempts WHERE session_id=p_session; END IF;
  RETURN to_jsonb(a) || jsonb_build_object('fresh',fresh);
END $$;

CREATE FUNCTION public.album_delivery_confirm(p_user uuid,p_session text,p_receipt jsonb)
RETURNS jsonb LANGUAGE plpgsql SET search_path = public AS $$
DECLARE s public.album_delivery_sessions; a public.album_delivery_attempts; pid text;
BEGIN
  SELECT * INTO s FROM public.album_delivery_sessions WHERE id=p_session AND user_id=p_user FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'album_session_not_found'; END IF;
  SELECT * INTO a FROM public.album_delivery_attempts WHERE session_id=p_session FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'album_checkout_not_found'; END IF;
  pid := p_receipt->>'id';
  IF pid IS NULL OR pid !~ '^[0-9]+$' OR p_receipt->>'external_reference' IS DISTINCT FROM 'album15|'||a.id::text OR p_receipt#>>'{metadata,user_id}' IS DISTINCT FROM p_user::text OR p_receipt#>>'{metadata,session_id}' IS DISTINCT FROM p_session OR p_receipt#>>'{metadata,selection_hash}' IS DISTINCT FROM s.selection_hash THEN RAISE EXCEPTION 'album_receipt_identity_conflict'; END IF;
  IF a.payment_id IS NOT NULL AND a.payment_id <> pid THEN RAISE EXCEPTION 'album_payment_identity_conflict'; END IF;
  IF p_receipt->>'status' IN ('refunded','charged_back') AND s.payment_id=pid THEN UPDATE public.album_delivery_sessions SET status='withdrawn',updated_at=now() WHERE id=p_session; RETURN jsonb_build_object('paid',false,'status','withdrawn'); END IF;
  IF s.status='withdrawn' THEN RETURN jsonb_build_object('paid',false,'status','withdrawn'); END IF;
  IF p_receipt->>'status' IS DISTINCT FROM 'approved' THEN RETURN jsonb_build_object('paid',false,'status',coalesce(p_receipt->>'status','pending')); END IF;
  IF p_receipt->>'currency_id' IS DISTINCT FROM 'BRL' OR (p_receipt->>'transaction_amount')::numeric IS DISTINCT FROM 50 OR coalesce((p_receipt->>'transaction_amount_refunded')::numeric,0) <> 0 OR p_receipt->>'payment_method_id' IS DISTINCT FROM 'pix' OR p_receipt#>>'{metadata,posts_count}' IS DISTINCT FROM '15' THEN RAISE EXCEPTION 'album_receipt_amount_or_method_conflict'; END IF;
  IF (p_receipt->>'date_approved')::timestamptz < s.created_at THEN RAISE EXCEPTION 'historical_album_payment_rejected'; END IF;
  IF p_receipt->>'date_approved' IS NULL THEN RAISE EXCEPTION 'album_approval_time_required'; END IF;
  UPDATE public.album_delivery_attempts SET payment_id=pid,status='approved' WHERE session_id=p_session;
  UPDATE public.album_delivery_sessions SET payment_id=pid,status=CASE WHEN status='completed' THEN status ELSE 'paid' END,updated_at=now() WHERE id=p_session;
  RETURN jsonb_build_object('paid',true,'status','approved');
END $$;

CREATE FUNCTION public.album_delivery_claim(p_user uuid,p_session text,p_scene text,p_reference_hash text)
RETURNS jsonb LANGUAGE plpgsql SET search_path = public AS $$
DECLARE s public.album_delivery_sessions; photo public.album_delivery_photos; fresh boolean := false;
BEGIN
  SELECT * INTO s FROM public.album_delivery_sessions WHERE id=p_session AND user_id=p_user FOR UPDATE;
  IF NOT FOUND OR s.status NOT IN ('paid','completed') OR s.payment_id IS NULL THEN RAISE EXCEPTION 'album_payment_required'; END IF;
  IF s.reference_hash <> p_reference_hash THEN RAISE EXCEPTION 'album_reference_conflict'; END IF;
  SELECT * INTO photo FROM public.album_delivery_photos WHERE session_id=p_session AND scene_id=p_scene FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'album_scene_not_purchased'; END IF;
  IF photo.state='ready' THEN
    UPDATE public.album_delivery_photos SET state='processing',attempt_id=gen_random_uuid(),updated_at=now() WHERE session_id=p_session AND scene_id=p_scene RETURNING * INTO photo;
    fresh := true;
  END IF;
  RETURN to_jsonb(photo)||jsonb_build_object('fresh',fresh,'reference_path',s.reference_path,'scene',(SELECT x FROM jsonb_array_elements(s.selection) x WHERE x->>'id'=p_scene));
END $$;

CREATE FUNCTION public.album_delivery_finish(p_user uuid,p_session text,p_scene text,p_attempt uuid,p_path text,p_metadata jsonb,p_failed boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SET search_path = public AS $$
DECLARE s public.album_delivery_sessions; photo public.album_delivery_photos;
BEGIN
  SELECT * INTO s FROM public.album_delivery_sessions WHERE id=p_session AND user_id=p_user FOR UPDATE;
  IF NOT FOUND OR s.status NOT IN ('paid','completed') THEN RAISE EXCEPTION 'album_payment_required'; END IF;
  SELECT * INTO photo FROM public.album_delivery_photos WHERE session_id=p_session AND scene_id=p_scene FOR UPDATE;
  IF NOT FOUND OR photo.attempt_id IS DISTINCT FROM p_attempt THEN RAISE EXCEPTION 'album_attempt_conflict'; END IF;
  IF photo.state='completed' THEN RETURN to_jsonb(photo); END IF;
  IF p_failed THEN
    UPDATE public.album_delivery_photos SET state='ready',updated_at=now() WHERE session_id=p_session AND scene_id=p_scene RETURNING * INTO photo;
  ELSE
    IF p_path IS DISTINCT FROM 'users/'||p_user::text||'/studio-albums/'||p_session||'/original-'||p_attempt::text||'.png' THEN RAISE EXCEPTION 'album_storage_identity_conflict'; END IF;
    UPDATE public.album_delivery_photos SET state='completed',storage_path=p_path,metadata=coalesce(p_metadata,'{}'),updated_at=now() WHERE session_id=p_session AND scene_id=p_scene RETURNING * INTO photo;
    IF NOT EXISTS(SELECT 1 FROM public.album_delivery_photos WHERE session_id=p_session AND state<>'completed') THEN UPDATE public.album_delivery_sessions SET status='completed',updated_at=now() WHERE id=p_session; END IF;
  END IF;
  RETURN to_jsonb(photo);
END $$;

REVOKE ALL ON FUNCTION public.album_delivery_create(uuid,text,text,jsonb,text,text,text,jsonb),public.album_delivery_checkout(uuid,text),public.album_delivery_confirm(uuid,text,jsonb),public.album_delivery_claim(uuid,text,text,text),public.album_delivery_finish(uuid,text,text,uuid,text,jsonb,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.album_delivery_create(uuid,text,text,jsonb,text,text,text,jsonb),public.album_delivery_checkout(uuid,text),public.album_delivery_confirm(uuid,text,jsonb),public.album_delivery_claim(uuid,text,text,text),public.album_delivery_finish(uuid,text,text,uuid,text,jsonb,boolean) TO service_role;