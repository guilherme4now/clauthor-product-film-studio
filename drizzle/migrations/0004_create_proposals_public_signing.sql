CREATE TABLE public.proposals (
  id text PRIMARY KEY,
  user_id uuid NOT NULL,
  share_token text UNIQUE NOT NULL,
  title text NOT NULL,
  client_name text NOT NULL,
  client_company text,
  client_email text,
  status text NOT NULL DEFAULT 'Aguardando aprovação',
  investment_label text,
  payload jsonb NOT NULL,
  client_signature jsonb,
  signed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.proposals TO authenticated;
GRANT ALL ON public.proposals TO service_role;
ALTER TABLE public.proposals ENABLE ROW LEVEL SECURITY;
CREATE POLICY proposals_owner_select ON public.proposals FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY proposals_owner_insert ON public.proposals FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY proposals_owner_update ON public.proposals FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY proposals_owner_delete ON public.proposals FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE INDEX proposals_user_updated_idx ON public.proposals (user_id, updated_at DESC);
-- UNIQUE on share_token above already creates the requested unique index.
COMMENT ON COLUMN public.proposals.user_id IS 'Owner auth UUID; no foreign key to managed auth schema per Lovable Cloud rules.';
CREATE TRIGGER proposals_updated_at BEFORE UPDATE ON public.proposals FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE FUNCTION public.get_proposal_by_share_token(p_token text)
RETURNS SETOF public.proposals
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT p.* FROM public.proposals AS p
  WHERE p.share_token = p_token AND p_token IS NOT NULL AND length(btrim(p_token)) > 0
  LIMIT 1;
$$;

CREATE FUNCTION public.sign_proposal_by_share_token(p_token text, p_signature jsonb)
RETURNS SETOF public.proposals
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_now timestamptz := now();
  v_proposal public.proposals%ROWTYPE;
  v_signature jsonb;
  v_event jsonb;
BEGIN
  IF p_token IS NULL OR length(btrim(p_token)) = 0 THEN
    RAISE EXCEPTION 'Invalid share token' USING ERRCODE = '22023';
  END IF;
  IF p_signature IS NULL OR jsonb_typeof(p_signature) IS DISTINCT FROM 'object' OR p_signature = '{}'::jsonb THEN
    RAISE EXCEPTION 'Signature must be a non-empty JSON object' USING ERRCODE = '22023';
  END IF;
  SELECT p.* INTO v_proposal FROM public.proposals AS p WHERE p.share_token = p_token FOR UPDATE;
  IF NOT FOUND OR v_proposal.signed_at IS NOT NULL OR v_proposal.client_signature IS NOT NULL OR v_proposal.status = 'Assinada pelo cliente' THEN
    RETURN;
  END IF;
  IF jsonb_typeof(v_proposal.payload) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Proposal payload must be a JSON object' USING ERRCODE = '22023';
  END IF;
  v_signature := p_signature || jsonb_build_object('timestamp', v_now);
  v_event := jsonb_build_object(
    'id', 'ev-' || pg_catalog.gen_random_uuid()::text,
    'timestamp', v_now,
    'action', 'Assinada pelo cliente',
    'actor', coalesce(nullif(p_signature->>'name', ''), nullif(p_signature->>'nome', ''), v_proposal.client_name),
    'detail', 'Assinatura registrada pelo link público.'
  );
  RETURN QUERY UPDATE public.proposals AS p
  SET client_signature = v_signature,
      signed_at = v_now,
      status = 'Assinada pelo cliente',
      updated_at = v_now,
      payload = p.payload || jsonb_build_object(
        'status', 'Assinada pelo cliente',
        'clientSignature', v_signature,
        'signedAt', v_now,
        'updatedAt', v_now,
        'auditTrail', jsonb_build_array(v_event) || CASE WHEN jsonb_typeof(p.payload->'auditTrail') = 'array' THEN p.payload->'auditTrail' ELSE '[]'::jsonb END
      )
  WHERE p.id = v_proposal.id AND p.signed_at IS NULL AND p.client_signature IS NULL
  RETURNING p.*;
END;
$$;
REVOKE ALL ON FUNCTION public.get_proposal_by_share_token(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.sign_proposal_by_share_token(text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_proposal_by_share_token(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sign_proposal_by_share_token(text, jsonb) TO anon, authenticated;
ALTER PUBLICATION supabase_realtime ADD TABLE public.proposals;