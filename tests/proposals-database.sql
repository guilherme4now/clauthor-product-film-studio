-- Integration regression tests; everything is rolled back, including fixtures.
BEGIN;
INSERT INTO public.proposals (id, user_id, share_token, title, client_name, payload)
VALUES ('__proposal_regression__', '00000000-0000-4000-8000-000000000001', '__proposal_regression_token__', 'Teste', 'Cliente teste', '{"auditTrail":[{"action":"Original"}]}');

SET LOCAL ROLE anon;
DO $$
DECLARE v_count integer; v_row public.proposals%ROWTYPE;
BEGIN
  IF has_table_privilege(current_user, 'public.proposals', 'SELECT') THEN
    RAISE EXCEPTION 'Anonymous users must not read the table directly';
  END IF;
  SELECT count(*) INTO v_count FROM public.get_proposal_by_share_token('__missing_token__');
  IF v_count <> 0 THEN RAISE EXCEPTION 'Unknown token must return no rows'; END IF;
  SELECT count(*) INTO v_count FROM public.get_proposal_by_share_token('__proposal_regression_token__');
  IF v_count <> 1 THEN RAISE EXCEPTION 'Valid token must return exactly one proposal'; END IF;
  SELECT * INTO v_row FROM public.get_proposal_by_share_token('__proposal_regression_token__');
  IF v_row.status IS DISTINCT FROM 'Aguardando aprovação' THEN RAISE EXCEPTION 'Wrong default status'; END IF;
  SELECT * INTO v_row FROM public.sign_proposal_by_share_token('__proposal_regression_token__', '{"name":"Cliente teste","hash":"test-hash"}');
  IF v_row.status IS DISTINCT FROM 'Assinada pelo cliente' OR v_row.signed_at IS NULL OR v_row.client_signature->>'name' IS DISTINCT FROM 'Cliente teste' THEN
    RAISE EXCEPTION 'Signature was not persisted';
  END IF;
  IF jsonb_array_length(v_row.payload->'auditTrail') <> 2 OR v_row.payload->'auditTrail'->0->>'action' IS DISTINCT FROM 'Assinada pelo cliente' THEN
    RAISE EXCEPTION 'Signature must prepend one audit event and preserve the original';
  END IF;
  SELECT count(*) INTO v_count FROM public.sign_proposal_by_share_token('__proposal_regression_token__', '{"name":"Outra pessoa"}');
  IF v_count <> 0 THEN RAISE EXCEPTION 'A second signature must not modify the proposal'; END IF;
  SELECT * INTO v_row FROM public.get_proposal_by_share_token('__proposal_regression_token__');
  IF jsonb_array_length(v_row.payload->'auditTrail') <> 2 OR v_row.client_signature->>'name' IS DISTINCT FROM 'Cliente teste' THEN
    RAISE EXCEPTION 'Repeat signing changed the original evidence';
  END IF;
END;
$$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
SELECT set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
DO $$
DECLARE v_count integer;
BEGIN
  SELECT count(*) INTO v_count FROM public.proposals WHERE id = '__proposal_regression__';
  IF v_count <> 0 THEN RAISE EXCEPTION 'Another owner must not read this proposal'; END IF;
  UPDATE public.proposals SET title = 'Forbidden' WHERE id = '__proposal_regression__';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 0 THEN RAISE EXCEPTION 'Another owner must not update this proposal'; END IF;
  DELETE FROM public.proposals WHERE id = '__proposal_regression__';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 0 THEN RAISE EXCEPTION 'Another owner must not delete this proposal'; END IF;
  BEGIN
    INSERT INTO public.proposals (id, user_id, share_token, title, client_name, payload)
    VALUES ('__forbidden_proposal__', '00000000-0000-4000-8000-000000000001', '__forbidden_token__', 'Teste', 'Cliente', '{}');
    RAISE EXCEPTION 'Another owner must not insert this proposal';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;

SELECT set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
SELECT set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
DO $$
DECLARE v_count integer;
BEGIN
  SELECT count(*) INTO v_count FROM public.proposals WHERE id = '__proposal_regression__';
  IF v_count <> 1 THEN RAISE EXCEPTION 'Owner must read their proposal'; END IF;
  INSERT INTO public.proposals (id, user_id, share_token, title, client_name, payload)
  VALUES ('__owner_proposal__', auth.uid(), '__owner_token__', 'Teste', 'Cliente', '{}');
  UPDATE public.proposals SET title = 'Editada' WHERE id = '__owner_proposal__';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 1 THEN RAISE EXCEPTION 'Owner must update their proposal'; END IF;
  DELETE FROM public.proposals WHERE id = '__owner_proposal__';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 1 THEN RAISE EXCEPTION 'Owner must delete their proposal'; END IF;
END;
$$;
ROLLBACK;