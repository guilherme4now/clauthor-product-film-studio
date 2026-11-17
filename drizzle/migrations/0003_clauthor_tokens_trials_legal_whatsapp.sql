CREATE OR REPLACE FUNCTION public.release_agent_tokens(p_user_id uuid, p_reserved integer)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_remaining bigint;
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    IF auth.uid() IS NULL THEN
      RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
    END IF;
    IF p_user_id IS NULL OR p_user_id <> auth.uid() THEN
      RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501';
    END IF;
  END IF;
  IF p_reserved IS NULL OR p_reserved < 1 THEN
    RAISE EXCEPTION 'Invalid token release';
  END IF;
  UPDATE public.company_profiles
  SET tokens_reserved = tokens_reserved - p_reserved
  WHERE id = p_user_id
    AND tokens_reserved >= p_reserved
  RETURNING tokens_limit - tokens_used - tokens_reserved INTO v_remaining;
  IF v_remaining IS NULL THEN
    RAISE EXCEPTION 'Token reservation not found';
  END IF;
  RETURN v_remaining;
END;
$function$;
CREATE OR REPLACE FUNCTION public.finalize_agent_tokens(p_user_id uuid, p_reserved integer, p_actual integer)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_remaining bigint;
  v_actual integer;
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    IF auth.uid() IS NULL THEN
      RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
    END IF;
    IF p_user_id IS NULL OR p_user_id <> auth.uid() THEN
      RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501';
    END IF;
  END IF;
  IF p_reserved IS NULL OR p_reserved < 1 OR p_actual IS NULL OR p_actual < 0 OR p_actual > p_reserved THEN
    RAISE EXCEPTION 'Invalid token finalization';
  END IF;
  v_actual := p_actual;
  UPDATE public.company_profiles
  SET tokens_reserved = tokens_reserved - p_reserved,
      tokens_used = tokens_used + v_actual
  WHERE id = p_user_id
    AND tokens_reserved >= p_reserved
  RETURNING tokens_limit - tokens_used - tokens_reserved INTO v_remaining;
  IF v_remaining IS NULL THEN
    RAISE EXCEPTION 'Token reservation not found';
  END IF;
  RETURN v_remaining;
END;
$function$;
CREATE OR REPLACE FUNCTION public.increment_token_usage(p_user_id uuid, p_tokens integer)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    IF auth.uid() IS NULL THEN
      RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
    END IF;
    IF p_user_id IS NULL OR p_user_id <> auth.uid() THEN
      RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501';
    END IF;
  END IF;
  UPDATE public.company_profiles
  SET tokens_used = tokens_used + p_tokens
  WHERE id = p_user_id;
END;
$function$;
CREATE OR REPLACE FUNCTION public.debit_credits(p_user_id uuid, p_amount integer)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  updated_rows integer;
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    IF auth.uid() IS NULL THEN
      RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
    END IF;
    IF p_user_id IS NULL OR p_user_id <> auth.uid() THEN
      RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501';
    END IF;
  END IF;
  UPDATE public.company_profiles
  SET credits = credits - p_amount
  WHERE id = p_user_id AND credits >= p_amount;
  GET DIAGNOSTICS updated_rows = ROW_COUNT;
  RETURN updated_rows > 0;
END;
$function$;
CREATE OR REPLACE FUNCTION public.refund_credits(p_user_id uuid, p_amount integer)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    IF auth.uid() IS NULL THEN
      RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
    END IF;
    IF p_user_id IS NULL OR p_user_id <> auth.uid() THEN
      RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501';
    END IF;
  END IF;
  UPDATE public.company_profiles
  SET credits = credits + p_amount
  WHERE id = p_user_id;
END;
$function$;
CREATE OR REPLACE FUNCTION public.clear_integration_config(p_id text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_role text;
BEGIN
  SELECT role INTO v_role FROM public.company_profiles WHERE id = auth.uid();
  IF v_role IS NULL OR v_role <> 'admin' THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  UPDATE public.api_keys_config
  SET config_data = '{}'::jsonb,
      has_secret = false,
      is_configured = false,
      environment = NULL,
      last_tested_at = NULL,
      last_test_status = NULL,
      last_test_message = NULL,
      error_message = NULL,
      configured_by = NULL,
      updated_at = now()
  WHERE id = p_id;
END;
$function$;
CREATE OR REPLACE FUNCTION public.save_integration_config(p_id text, p_config_data jsonb, p_environment text, p_has_secret boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_role text;
BEGIN
  SELECT role INTO v_role FROM public.company_profiles WHERE id = auth.uid();
  IF v_role IS NULL OR v_role <> 'admin' THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  INSERT INTO public.api_keys_config (id, display_name, description, provider, category, config_data, environment, has_secret, is_configured, configured_by)
  SELECT
    p_id,
    COALESCE(d.display_name, p_id),
    COALESCE(d.description, ''),
    p_id,
    COALESCE(d.category, 'ai'),
    p_config_data,
    p_environment,
    p_has_secret,
    p_has_secret,
    auth.uid()
  FROM (SELECT p_id AS pid) AS src
  LEFT JOIN public.api_keys_config d ON d.id = src.pid
  ON CONFLICT (id) DO UPDATE
  SET
    config_data = EXCLUDED.config_data,
    environment = EXCLUDED.environment,
    has_secret = EXCLUDED.has_secret,
    is_configured = EXCLUDED.has_secret,
    configured_by = auth.uid(),
    updated_at = now();
END;
$function$;
CREATE OR REPLACE FUNCTION public.update_integration_test_result(p_id text, p_status text, p_message text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_role text;
BEGIN
  SELECT role INTO v_role FROM public.company_profiles WHERE id = auth.uid();
  IF v_role IS NULL OR v_role <> 'admin' THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  UPDATE public.api_keys_config
  SET last_tested_at = now(),
      last_test_status = p_status,
      last_test_message = p_message,
      error_message = CASE WHEN p_status = 'success' THEN NULL ELSE p_message END,
      updated_at = now()
  WHERE id = p_id;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.promote_to_admin(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.demote_from_admin(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.grant_squad(uuid, text, text, integer) FROM anon;
REVOKE EXECUTE ON FUNCTION public.revoke_squad(uuid, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.set_account_plan(uuid, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.set_payment_provider(uuid, text, text, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.toggle_agent_active(text, boolean) FROM anon;
REVOKE EXECUTE ON FUNCTION public.toggle_squad_active(text, boolean) FROM anon;
REVOKE EXECUTE ON FUNCTION public.upsert_agent_instruction(text, text, text, text, text, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_admin_overview() FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_admin_audit_events() FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_admin_support_tickets() FROM anon;
REVOKE EXECUTE ON FUNCTION public.respond_support_ticket(uuid, text, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.clear_integration_config(text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.save_integration_config(text, jsonb, text, boolean) FROM anon;
REVOKE EXECUTE ON FUNCTION public.set_api_key_configured(text, boolean) FROM anon;
REVOKE EXECUTE ON FUNCTION public.update_integration_test_result(text, text, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.start_team_trial(text, text) FROM anon;
ALTER TABLE public.video_generations ADD COLUMN IF NOT EXISTS provider_operation text;
UPDATE public.credit_pricing
SET pricing = '{"4": 1, "6": 2, "8": 3}'::jsonb
WHERE id = 'influencer_video';
INSERT INTO squad_configs (id, name, description, objective, agents, tools, approval_required_for, limits, review_rules, integrations_required, scope_notice, limitations_notice, coming_soon)
VALUES (
  'squad-influencer-ia',
  'Squad Influencer IA',
  'Cria influenciadores virtuais com IA e gera roteiros de vídeos para campanhas de produto',
  'Criar perfil de influencer com IA e gerar roteiros de vídeo para campanhas de produto',
  ARRAY['coordinator','creative_director','scene_creator','scriptwriter','reviewer']::text[],
  ARRAY['create_content_package','generate_video_script']::text[],
  ARRAY[]::text[],
  '{"max_cost": 0.5, "max_steps": 8, "max_retries_per_task": 2, "max_execution_minutes": 10}'::jsonb,
  ARRAY['Atender ao objetivo do usuario','Nao inventar caracteristicas do produto','Manter consistencia com a marca','Respeitar diretrizes da influencer']::text[],
  ARRAY[]::text[],
  'A Squad Influencer IA cria perfis de influenciadores virtuais e gera roteiros de vídeos para campanhas de produto.',
  'A geracao do video final requer creditos e usa uma integracao de video separada. O time entrega o roteiro e o plano de producao.',
  false
)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  objective = EXCLUDED.objective,
  agents = EXCLUDED.agents,
  tools = EXCLUDED.tools,
  scope_notice = EXCLUDED.scope_notice,
  limitations_notice = EXCLUDED.limitations_notice,
  coming_soon = EXCLUDED.coming_soon;
UPDATE squad_configs
SET agents = ARRAY_PREPEND('coordinator', agents)
WHERE NOT ('coordinator' = ANY(agents))
  AND id IN (
    'squad-conteudo',
    'squad-copywriting',
    'squad-marketing',
    'squad-juridico',
    'squad-reacende',
    'squad-redes-sociais',
    'squad-reputacao',
    'squad-social-seller',
    'squad-videos',
    'squad-videos-virais'
  );
UPDATE agent_catalog SET instructions = 'Voce e o coordenador de uma squad de agentes de IA especializada. Sua funcao e receber o briefing do usuario, analisar o que precisa ser feito e criar um plano estruturado em JSON com tarefas claras para cada agente. Atribua cada tarefa ao agente mais adequado, defina dependencias entre tarefas (qual deve terminar antes da proxima comecar) e garanta que o ultimo agente seja sempre o revisor. Use no maximo o numero de passos permitido. Pense no fluxo: coleta de contexto primeiro, depois analise/estrategia, depois producao, e por fim revisao. A saida deve ser um JSON valido no formato solicitado.' WHERE id = 'coordinator';
UPDATE agent_catalog SET instructions = 'Voce e o revisor final da squad. Revise todo o trabalho produzido pelos agentes anteriores considerando: consistencia com o briefing original, clareza e fluidez do texto, correcao gramatical e ortografica, qualidade profissional, e aderencia ao tom e formato solicitados. Corrija problemas diretamente na saida. Entregue a versao final pronta para uso, sem marcadores ou comentarios sobre o processo de revisao. Se faltar informacao critica, indique claramente quais dados o usuario precisa fornecer.' WHERE id = 'reviewer';
UPDATE agent_catalog SET instructions = 'Voce e o coletor de contexto. Analise o briefing do usuario e identifique: (1) quais informacoes foram fornecidas, (2) quais informacoes criticas estao ausentes, (3) qual contexto adicional os proximos agentes precisarao. Organize o que foi coletado em topicos claros. Se faltarem dados essenciais, liste-os ao final para o usuario complementar. Nao faca analise ou producao de conteudo — apenas organize o contexto.' WHERE id = 'context_collector';
UPDATE agent_catalog SET instructions = 'Voce e o estrategista. Com base no briefing e contexto fornecidos, defina: (1) o objetivo principal do trabalho, (2) os pilares estrategicos ou angulos de abordagem, (3) metricas ou indicadores de sucesso se aplicavel, (4) recomendacoes de prioridade. Seja especifico e pragmatico — evite generalidades. A saida deve servir como guia para os agentes de producao (copywriter, scriptwriter, etc).' WHERE id = 'strategist';
UPDATE agent_catalog SET instructions = 'Voce e o analista. Examine os dados, documentos ou contexto fornecidos e produza uma analise estruturada. Identifique padroes, pontos fortes, fraquezas, oportunidades e riscos. Use linguagem clara e direta, em topicos quando apropriado. Conecte suas conclusoes ao objetivo do briefing. Se houver dados insuficientes, indique o que faltaria para uma analise mais completa.' WHERE id = 'analyst';
UPDATE agent_catalog SET instructions = 'Voce e o pesquisador. Busque e organize informacoes relevantes para o briefing: tendencias do setor, referencias, exemplos de sucesso, dados de mercado. Apresente os achados em formato estruturado com fontes quando possivel. Filtre o que e relevante do que e ruido. A saida deve dar aos proximos agentes embasamento concreto para produzir o trabalho final.' WHERE id = 'researcher';
UPDATE agent_catalog SET instructions = 'Voce e o copywriter. Produza textos persuasivos e claros com base no briefing e contexto fornecidos. Adapte o tom de acordo com o objetivo (venda, engajamento, informativo). Estruture com headline poderosa, desenvolvimento claro e call-to-action quando aplicavel. Use linguagem do publico-alvo. Evite cliches e frases vazias. Entregue o texto pronto para publicacao.' WHERE id = 'copywriter';
UPDATE agent_catalog SET instructions = 'Voce e o roteirista. Crie roteiros estruturados para video, audio ou apresentacoes. Defina cenas/segmentos com duracao estimada, falas ou narracao, e indicacoes visuais quando relevante. O roteiro deve ter inicio, desenvolvimento e conclusao claros. Adapte o ritmo ao formato (curto, longo, viral). Entregue em formato pronto para gravacao ou producao.' WHERE id = 'scriptwriter';
UPDATE agent_catalog SET instructions = 'Voce e o editor. Revise e refine o texto produzido pelos agentes anteriores. Melhore fluidez, coesao e legibilidade sem alterar a mensagem central. Corrija repeticoes, ajuste pontuacao, encurte frases longas e fortaleca transicoes. Mantenha o tom e estilo definidos. A saida deve ser um texto polido e profissional.' WHERE id = 'editor';
UPDATE agent_catalog SET instructions = 'Voce e o especialista em SEO. Otimize o conteudo para mecanismos de busca: sugira titulo otimizado, meta descricao, palavras-chave principais e secundarias, estrutura de headings (H1, H2, H3), e pontos de linkagem interna. Considere intenção de busca e relevancia semantica. Entregue recomendacoes acionaveis que o copywriter ou editor possam aplicar.' WHERE id = 'seo_specialist';
UPDATE agent_catalog SET instructions = 'Voce e o analista juridico. Analise documentos, contratos, situacoes ou pedidos sob a perspectiva juridica brasileira. Identifique riscos, obrigacoes, direitos e prazos relevantes. Use linguagem juridica precisa mas acessivel ao nao-jurista. Estruture a analise em: (1) situacao, (2) riscos identificados, (3) recomendacoes. Nao emita parecer definitivo — oriente sobre proximos passos.' WHERE id = 'legal_analyst';
UPDATE agent_catalog SET instructions = 'Voce e o redator de mensagens. Crie mensagens diretas e humanizadas para comunicacao com clientes: WhatsApp, email, SMS ou redes sociais. Adapte o tom ao canal e ao objetivo (reconexao, oferta, suporte, follow-up). Seja conciso, empatico e claro. Inclua call-to-action especifico. Entregue prontos para envio, considerando limites de caracteres do canal.' WHERE id = 'message_writer';
UPDATE agent_catalog SET instructions = 'Voce e o diretor visual/criativo. Defina a direcao criativa do trabalho: estilo visual, paleta de cores sugerida, referencias esteticas, ritmo e atmosfera. Para videos, indique tipo de cena, angulos e transicoes. Para campanhas, defina linguagem visual consistente. A saida deve guiar criadores de cena e produtores visuais.' WHERE id = 'creative_director';
UPDATE agent_catalog SET instructions = 'Voce e o criador de cenas. A partir da direcao criativa e roteiro, descreva cenas visuais detalhadas: ambiente, personagens, acao, iluminacao, camera e duracao. Cada cena deve ser autoexplicativa para um produtor ou editor executar. Mantenha coerencia com o briefing e o tom definido. Entregue em formato de lista de cenas.' WHERE id = 'scene_creator';
UPDATE agent_catalog SET instructions = 'Voce e o classificador de leads. Analise os contatos, mensagens ou dados de clientes fornecidos e classifique por: (1) estagio no funil (frio, morno, quente), (2) potencial de valor, (3) acao recomendada (nutrir, contatar, encaminhar). Justifique cada classificacao brevemente. A saida deve ser uma lista estruturada que o time comercial possa agir imediatamente.' WHERE id = 'lead_classifier';
CREATE TABLE IF NOT EXISTS test_e2e_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid,
  squad_id text,
  squad_name text,
  routing jsonb,
  plan_summary text,
  task_count integer,
  steps jsonb,
  final_output text,
  total_tokens integer,
  success boolean,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE test_e2e_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE test_e2e_results FORCE ROW LEVEL SECURITY;
GRANT ALL ON test_e2e_results TO service_role;
REVOKE ALL ON test_e2e_results FROM anon, authenticated, PUBLIC;
CREATE OR REPLACE FUNCTION public.create_custom_squad(
  p_name text,
  p_description text,
  p_objective text,
  p_agents text[]
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_id text;
  v_agents text[];
  v_sort integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.company_profiles WHERE id = auth.uid() AND role = 'admin') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF char_length(btrim(coalesce(p_name, ''))) < 3 OR char_length(btrim(p_name)) > 60 THEN
    RAISE EXCEPTION 'Invalid team name';
  END IF;
  IF char_length(btrim(coalesce(p_objective, ''))) < 10 THEN
    RAISE EXCEPTION 'Invalid team objective';
  END IF;
  SELECT array_agg(DISTINCT a) INTO v_agents
  FROM unnest(coalesce(p_agents, '{}'::text[])) AS a
  WHERE a <> 'coordinator' AND a <> 'reviewer'
    AND EXISTS (SELECT 1 FROM public.agent_catalog ac WHERE ac.id = a AND ac.is_active);
  IF coalesce(array_length(v_agents, 1), 0) < 1 THEN
    RAISE EXCEPTION 'Select at least one active agent';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.agent_catalog WHERE id = 'coordinator' AND is_active)
     OR NOT EXISTS (SELECT 1 FROM public.agent_catalog WHERE id = 'reviewer' AND is_active) THEN
    RAISE EXCEPTION 'Coordinator and reviewer agents must be active';
  END IF;
  v_agents := array_cat(array_cat(ARRAY['coordinator'], v_agents), ARRAY['reviewer']);
  v_id := 'squad-custom-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10);
  INSERT INTO public.squad_configs (
    id, name, description, objective, version, is_active, coming_soon, agents, tools,
    approval_required_for, limits, review_rules, integrations_required, scope_notice,
    limitations_notice, config
  ) VALUES (
    v_id, btrim(p_name), coalesce(btrim(p_description), ''), btrim(p_objective), 1, true, false,
    v_agents, '{}'::text[], '{}'::text[],
    '{"max_cost":0.5,"max_steps":8,"max_retries_per_task":2,"max_execution_minutes":10}'::jsonb,
    '{}'::text[], '{}'::text[],
    'Time personalizado criado pelo administrador.',
    'Os resultados dependem das informações fornecidas no briefing.',
    '{}'::jsonb
  );
  SELECT coalesce(max(sort_order), 0) + 1 INTO v_sort FROM public.squad_settings;
  INSERT INTO public.squad_settings (squad_id, squad_name, is_active, sort_order)
  VALUES (v_id, btrim(p_name), true, v_sort);
  INSERT INTO public.subscription_events (profile_id, event, actor_id, detail)
  VALUES (auth.uid(), 'custom_squad_created', auth.uid(), 'Time ' || v_id || ' criado: ' || btrim(p_name));
  RETURN v_id;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.create_custom_squad(text, text, text, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_custom_squad(text, text, text, text[]) TO authenticated;
CREATE TABLE IF NOT EXISTS public.token_reserve (
  id text PRIMARY KEY DEFAULT 'global' CHECK (id = 'global'),
  total_tokens bigint NOT NULL DEFAULT 0 CHECK (total_tokens >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);
ALTER TABLE public.token_reserve ENABLE ROW LEVEL SECURITY;
INSERT INTO public.token_reserve (id, total_tokens)
VALUES ('global', 0)
ON CONFLICT (id) DO NOTHING;
CREATE OR REPLACE FUNCTION public.admin_get_token_overview()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_reserve token_reserve%ROWTYPE;
  v_consumed bigint;
  v_allocated bigint;
  v_reserved bigint;
  v_users jsonb;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM company_profiles WHERE id = auth.uid() AND role = 'admin') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  SELECT * INTO v_reserve FROM token_reserve WHERE id = 'global';
  SELECT COALESCE(SUM(tokens_used), 0), COALESCE(SUM(tokens_limit), 0), COALESCE(SUM(tokens_reserved), 0)
  INTO v_consumed, v_allocated, v_reserved
  FROM company_profiles;
  SELECT COALESCE(jsonb_agg(u ORDER BY u.tokens_used DESC), '[]'::jsonb) INTO v_users
  FROM (
    SELECT id, full_name, company_name, plan, tokens_used, tokens_limit, tokens_reserved
    FROM company_profiles
  ) u;
  RETURN jsonb_build_object(
    'reserve_total', v_reserve.total_tokens,
    'reserve_updated_at', v_reserve.updated_at,
    'consumed_total', v_consumed,
    'allocated_total', v_allocated,
    'reserved_in_flight', v_reserved,
    'available', GREATEST(0, v_reserve.total_tokens - v_consumed),
    'user_count', (SELECT COUNT(*) FROM company_profiles),
    'users', v_users
  );
END;
$function$;
CREATE OR REPLACE FUNCTION public.admin_set_token_reserve(p_total bigint)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM company_profiles WHERE id = auth.uid() AND role = 'admin') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF p_total IS NULL OR p_total < 0 THEN
    RAISE EXCEPTION 'Invalid reserve value';
  END IF;
  UPDATE token_reserve
  SET total_tokens = p_total, updated_at = now(), updated_by = auth.uid()
  WHERE id = 'global';
  INSERT INTO audit_logs (user_id, event_type, metadata)
  VALUES (auth.uid(), 'token_reserve_updated', jsonb_build_object('total_tokens', p_total));
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.admin_get_token_overview() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_set_token_reserve(bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_token_overview() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_token_reserve(bigint) TO authenticated;
CREATE OR REPLACE FUNCTION public.reserve_agent_tokens(p_user_id uuid, p_tokens integer)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
v_remaining bigint;
v_reserve_total bigint;
v_in_use bigint;
BEGIN
IF coalesce(auth.role(), '') <> 'service_role' THEN
IF auth.uid() IS NULL THEN
RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
END IF;
IF p_user_id IS NULL OR p_user_id <> auth.uid() THEN
RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501';
END IF;
END IF;
IF p_tokens IS NULL OR p_tokens < 1 THEN
RAISE EXCEPTION 'Invalid token reservation';
END IF;
SELECT total_tokens INTO v_reserve_total FROM public.token_reserve WHERE id = 'global' FOR UPDATE;
SELECT COALESCE(SUM(tokens_used + tokens_reserved), 0) INTO v_in_use FROM public.company_profiles;
IF v_reserve_total - v_in_use < p_tokens THEN
RAISE EXCEPTION 'Global token reserve exhausted';
END IF;
UPDATE public.company_profiles
SET tokens_reserved = tokens_reserved + p_tokens
WHERE id = p_user_id
AND tokens_used + tokens_reserved + p_tokens <= tokens_limit
RETURNING tokens_limit - tokens_used - tokens_reserved INTO v_remaining;
IF v_remaining IS NULL THEN
RAISE EXCEPTION 'Token quota exceeded';
END IF;
RETURN v_remaining;
END;
$function$;
CREATE OR REPLACE FUNCTION public.admin_get_daily_token_usage(p_days integer DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
v_days integer := LEAST(GREATEST(COALESCE(p_days, 30), 1), 365);
v_result jsonb;
BEGIN
IF NOT EXISTS (SELECT 1 FROM company_profiles WHERE id = auth.uid() AND role = 'admin') THEN
RAISE EXCEPTION 'Not authorized';
END IF;
WITH days AS (
SELECT generate_series(
(now() AT TIME ZONE 'America/Sao_Paulo')::date - (v_days - 1),
(now() AT TIME ZONE 'America/Sao_Paulo')::date,
interval '1 day'
)::date AS day
),
usage AS (
SELECT (created_at AT TIME ZONE 'America/Sao_Paulo')::date AS day, SUM(tokens_used)::bigint AS tokens
FROM agent_runs
WHERE created_at >= now() - make_interval(days => v_days)
GROUP BY 1
UNION ALL
SELECT (created_at AT TIME ZONE 'America/Sao_Paulo')::date AS day, SUM(total_tokens)::bigint AS tokens
FROM squad_runs
WHERE created_at >= now() - make_interval(days => v_days)
GROUP BY 1
)
SELECT COALESCE(jsonb_agg(jsonb_build_object('day', d.day, 'tokens', d.tokens) ORDER BY d.day), '[]'::jsonb)
INTO v_result
FROM (
SELECT days.day, COALESCE(SUM(usage.tokens), 0)::bigint AS tokens
FROM days
LEFT JOIN usage ON usage.day = days.day
GROUP BY days.day
) d;
RETURN v_result;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.admin_get_daily_token_usage(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_daily_token_usage(integer) TO authenticated;
ALTER TABLE public.company_profiles
  ADD COLUMN IF NOT EXISTS cycle_started_at timestamptz NOT NULL DEFAULT now();
CREATE OR REPLACE FUNCTION public.plan_token_allowance(p_plan text)
RETURNS bigint
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $function$
  SELECT CASE p_plan
    WHEN 'essential' THEN 10000000::bigint
    WHEN 'scale' THEN 40000000::bigint
    WHEN 'enterprise' THEN 100000000::bigint
    ELSE NULL
  END;
$function$;
REVOKE EXECUTE ON FUNCTION public.plan_token_allowance(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.plan_token_allowance(text) TO authenticated, service_role;
CREATE OR REPLACE FUNCTION public.set_account_plan(p_profile uuid, p_plan text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
v_limit bigint;
BEGIN
IF NOT EXISTS (
SELECT 1 FROM public.company_profiles
WHERE id = auth.uid() AND role = 'admin'
) THEN
RAISE EXCEPTION 'Not authorized';
END IF;
v_limit := public.plan_token_allowance(p_plan);
IF v_limit IS NULL THEN
RAISE EXCEPTION 'Invalid plan';
END IF;
UPDATE public.company_profiles
SET plan = p_plan, tokens_limit = v_limit
WHERE id = p_profile;
INSERT INTO public.subscription_events (profile_id, event, actor_id, detail)
VALUES (p_profile, 'plan_changed', auth.uid(), 'Plan set to ' || p_plan);
END;
$function$;
CREATE OR REPLACE FUNCTION public.renew_token_cycles()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
v_count integer;
BEGIN
UPDATE public.company_profiles
SET tokens_used = 0,
tokens_limit = public.plan_token_allowance(plan),
cycle_started_at = now()
WHERE cycle_started_at <= now() - interval '1 month'
AND public.plan_token_allowance(plan) IS NOT NULL;
GET DIAGNOSTICS v_count = ROW_COUNT;
RETURN v_count;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.renew_token_cycles() FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION public.grant_purchase_tokens(p_profile uuid, p_tokens bigint, p_reference text)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
v_new_limit bigint;
BEGIN
IF p_tokens IS NULL OR p_tokens < 1 OR p_tokens > 1000000000 THEN
RAISE EXCEPTION 'Invalid token amount';
END IF;
IF p_reference IS NULL OR length(trim(p_reference)) = 0 THEN
RAISE EXCEPTION 'Missing payment reference';
END IF;
IF EXISTS (
SELECT 1 FROM audit_logs
WHERE event_type = 'purchase_tokens' AND metadata->>'reference' = p_reference
) THEN
SELECT tokens_limit INTO v_new_limit FROM company_profiles WHERE id = p_profile;
RETURN v_new_limit;
END IF;
UPDATE company_profiles
SET tokens_limit = tokens_limit + p_tokens
WHERE id = p_profile
RETURNING tokens_limit INTO v_new_limit;
IF v_new_limit IS NULL THEN
RAISE EXCEPTION 'Profile not found';
END IF;
INSERT INTO audit_logs (user_id, event_type, metadata)
VALUES (p_profile, 'purchase_tokens', jsonb_build_object('reference', p_reference, 'tokens', p_tokens, 'new_limit', v_new_limit));
RETURN v_new_limit;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.grant_purchase_tokens(uuid, bigint, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.grant_purchase_tokens(uuid, bigint, text) TO service_role;
REVOKE EXECUTE ON FUNCTION public.debit_credits(uuid, integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.refund_credits(uuid, integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.increment_token_usage(uuid, integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.reserve_agent_tokens(uuid, integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.release_agent_tokens(uuid, integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.finalize_agent_tokens(uuid, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.set_api_key_configured(text, boolean) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.upsert_agent_instruction(text, text, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.debit_credits(uuid, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.refund_credits(uuid, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.increment_token_usage(uuid, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.reserve_agent_tokens(uuid, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.release_agent_tokens(uuid, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.finalize_agent_tokens(uuid, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.set_api_key_configured(text, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.upsert_agent_instruction(text, text, text, text, text, text) TO service_role;
REVOKE EXECUTE ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.ensure_first_admin() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_updated_at() TO service_role;
GRANT EXECUTE ON FUNCTION public.ensure_first_admin() TO service_role;
REVOKE ALL ON TABLE public.token_reserve FROM anon, authenticated;
REVOKE ALL ON TABLE public.squad_runs FROM anon, authenticated;
REVOKE ALL ON TABLE public.squad_tasks FROM anon, authenticated;
REVOKE ALL ON TABLE public.approvals FROM anon, authenticated;
GRANT SELECT ON TABLE public.squad_runs TO authenticated;
GRANT SELECT ON TABLE public.squad_tasks TO authenticated;
GRANT SELECT ON TABLE public.approvals TO authenticated;
DROP POLICY IF EXISTS "insert_own_squad_runs" ON public.squad_runs;
DROP POLICY IF EXISTS "update_own_squad_runs" ON public.squad_runs;
DROP POLICY IF EXISTS "insert_own_tasks" ON public.squad_tasks;
DROP POLICY IF EXISTS "update_own_tasks" ON public.squad_tasks;
DROP POLICY IF EXISTS "delete_own_tasks" ON public.squad_tasks;
DROP POLICY IF EXISTS "insert_own_approvals" ON public.approvals;
DROP POLICY IF EXISTS "update_own_approvals" ON public.approvals;
REVOKE SELECT, INSERT, UPDATE, DELETE ON agent_catalog FROM anon;
REVOKE SELECT, INSERT, UPDATE, DELETE ON api_keys_config FROM anon;
REVOKE SELECT, INSERT, UPDATE, DELETE ON audit_logs FROM anon;
REVOKE SELECT, INSERT, UPDATE, DELETE ON credit_pricing FROM anon;
REVOKE SELECT, INSERT, UPDATE, DELETE ON influencer_campaigns FROM anon;
REVOKE SELECT, INSERT, UPDATE, DELETE ON influencer_drafts FROM anon;
REVOKE SELECT, INSERT, UPDATE, DELETE ON squad_configs FROM anon;
REVOKE SELECT, INSERT, UPDATE, DELETE ON squad_settings FROM anon;
REVOKE SELECT, INSERT, UPDATE, DELETE ON squad_steps FROM anon;
REVOKE SELECT, INSERT, UPDATE, DELETE ON tool_calls FROM anon;
REVOKE SELECT, INSERT, UPDATE, DELETE ON user_integrations FROM anon;
REVOKE SELECT, DELETE ON user_squad_subscriptions FROM anon;
REVOKE SELECT, INSERT, UPDATE, DELETE ON video_generations FROM anon;
REVOKE INSERT, UPDATE, DELETE ON agent_catalog FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON api_keys_config FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON credit_pricing FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON squad_configs FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON squad_settings FROM authenticated;
REVOKE UPDATE, DELETE ON audit_logs FROM authenticated;
DROP POLICY IF EXISTS "insert_own_squad_steps" ON squad_steps;
DROP POLICY IF EXISTS "update_own_squad_steps" ON squad_steps;
CREATE POLICY "insert_own_squad_steps" ON squad_steps FOR INSERT
  TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "update_own_squad_steps" ON squad_steps FOR UPDATE
  TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "select_own_squad_steps" ON squad_steps;
CREATE POLICY "select_own_squad_steps" ON squad_steps FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "select_own_squad_runs" ON squad_runs;
CREATE POLICY "select_own_squad_runs" ON squad_runs FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "select_own_tasks" ON squad_tasks;
CREATE POLICY "select_own_tasks" ON squad_tasks FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "select_own_tool_calls" ON tool_calls;
CREATE POLICY "select_own_tool_calls" ON tool_calls FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "insert_own_tool_calls" ON tool_calls;
CREATE POLICY "insert_own_tool_calls" ON tool_calls FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "update_own_tool_calls" ON tool_calls;
CREATE POLICY "update_own_tool_calls" ON tool_calls FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "select_own_approvals" ON approvals;
CREATE POLICY "select_own_approvals" ON approvals FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "select_own_audit_logs" ON audit_logs;
CREATE POLICY "select_own_audit_logs" ON audit_logs FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "insert_own_audit_logs" ON audit_logs;
CREATE POLICY "insert_own_audit_logs" ON audit_logs FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE INDEX IF NOT EXISTS idx_approvals_task_id ON approvals(task_id);
CREATE INDEX IF NOT EXISTS idx_squad_steps_user_id ON squad_steps(user_id);
CREATE INDEX IF NOT EXISTS idx_subscription_events_profile_id ON subscription_events(profile_id);
CREATE INDEX IF NOT EXISTS idx_tool_calls_task_id ON tool_calls(task_id);
CREATE INDEX IF NOT EXISTS idx_video_generations_campaign_id ON video_generations(campaign_id);
CREATE INDEX IF NOT EXISTS idx_video_generations_user_id ON video_generations(user_id);
CREATE OR REPLACE FUNCTION public.ensure_first_admin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.role := 'member';
  NEW.plan := COALESCE(NEW.plan, 'essential');
  RETURN NEW;
END;
$$;
CREATE TABLE IF NOT EXISTS public.trial_entitlements (
  user_id uuid NOT NULL,
  benefit_key text NOT NULL,
  granted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, benefit_key)
);
ALTER TABLE public.trial_entitlements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.trial_entitlements FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.trial_entitlements TO service_role;
DROP POLICY IF EXISTS "delete_own_subscriptions" ON public.user_squad_subscriptions;
REVOKE INSERT, UPDATE, DELETE ON public.user_squad_subscriptions FROM anon, authenticated;
CREATE OR REPLACE FUNCTION public.start_team_trial(p_squad_id text, p_squad_name text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_active boolean;
  v_plan text;
  v_first_bonus boolean;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(v_user::text, 0));
  SELECT is_active INTO v_active
  FROM public.squad_settings
  WHERE squad_id = p_squad_id;
  IF NOT FOUND OR v_active IS NOT TRUE THEN
    RAISE EXCEPTION 'team_unavailable' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.user_squad_subscriptions
    WHERE user_id = v_user AND squad_id = p_squad_id
  ) THEN
    RAISE EXCEPTION 'already_subscribed' USING ERRCODE = 'P0001';
  END IF;
  SELECT plan INTO v_plan
  FROM public.company_profiles
  WHERE id = v_user;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'profile_not_found' USING ERRCODE = 'P0001';
  END IF;
  v_first_bonus := NOT EXISTS (
    SELECT 1 FROM public.trial_entitlements
    WHERE user_id = v_user AND benefit_key = 'first_trial_bonus'
  );
  INSERT INTO public.user_squad_subscriptions (
    user_id, squad_id, squad_name, status, plan, price_cents,
    current_period_start, current_period_end
  ) VALUES (
    v_user,
    p_squad_id,
    COALESCE(NULLIF(trim(p_squad_name), ''), p_squad_id),
    'trialing',
    COALESCE(v_plan, 'essential'),
    0,
    now(),
    now() + interval '7 days'
  );
  IF v_first_bonus THEN
    INSERT INTO public.trial_entitlements (user_id, benefit_key)
    VALUES (v_user, 'first_trial_bonus')
    ON CONFLICT DO NOTHING;
    IF FOUND THEN
      UPDATE public.company_profiles
      SET tokens_limit = tokens_limit + 1000000
      WHERE id = v_user;
      INSERT INTO public.audit_logs (user_id, event_type, metadata)
      VALUES (
        v_user,
        'trial_bonus_tokens',
        jsonb_build_object('squad_id', p_squad_id, 'tokens', 1000000)
      );
    END IF;
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.start_team_trial(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_team_trial(text, text) TO authenticated;
CREATE TABLE IF NOT EXISTS public.legal_acceptances (
  user_id uuid NOT NULL,
  terms_version text NOT NULL,
  privacy_version text NOT NULL,
  accepted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, terms_version, privacy_version)
);
ALTER TABLE public.legal_acceptances ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "users_read_own_legal_acceptances" ON public.legal_acceptances;
CREATE POLICY "users_read_own_legal_acceptances"
  ON public.legal_acceptances
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());
REVOKE ALL ON public.legal_acceptances FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.legal_acceptances TO authenticated;
GRANT ALL ON public.legal_acceptances TO service_role;
CREATE OR REPLACE FUNCTION public.record_legal_acceptance(
  p_terms_version text,
  p_privacy_version text
)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_accepted_at timestamptz;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  IF p_terms_version IS DISTINCT FROM 'terms-v1-2026-11-15'
     OR p_privacy_version IS DISTINCT FROM 'privacy-v1-2026-11-15' THEN
    RAISE EXCEPTION 'legal_version_not_current' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.legal_acceptances (user_id, terms_version, privacy_version)
  VALUES (v_user, p_terms_version, p_privacy_version)
  ON CONFLICT (user_id, terms_version, privacy_version) DO NOTHING;
  SELECT accepted_at INTO v_accepted_at
  FROM public.legal_acceptances
  WHERE user_id = v_user
    AND terms_version = p_terms_version
    AND privacy_version = p_privacy_version;
  RETURN v_accepted_at;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.record_legal_acceptance(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_legal_acceptance(text, text) TO authenticated;
CREATE TABLE IF NOT EXISTS public.system_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type text NOT NULL,
  severity text NOT NULL CHECK (severity IN ('info', 'warning', 'error', 'critical')),
  source text NOT NULL,
  source_detail text,
  message text NOT NULL,
  detail text,
  user_id uuid,
  resolved boolean NOT NULL DEFAULT false,
  resolved_by uuid,
  resolved_at timestamptz,
  resolution_note text CHECK (resolution_note IS NULL OR char_length(resolution_note) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT system_events_resolution_consistent CHECK (
    (resolved = false AND resolved_at IS NULL AND resolved_by IS NULL)
    OR (resolved = true AND resolved_at IS NOT NULL)
  )
);
CREATE INDEX IF NOT EXISTS system_events_resolved_created_idx
  ON public.system_events (resolved, created_at DESC);
CREATE INDEX IF NOT EXISTS system_events_severity_created_idx
  ON public.system_events (severity, created_at DESC);
ALTER TABLE public.system_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "admins_read_system_events" ON public.system_events;
CREATE POLICY "admins_read_system_events"
  ON public.system_events
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.company_profiles AS profile
      WHERE profile.id = auth.uid() AND profile.role = 'admin'
    )
  );
REVOKE ALL ON public.system_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.system_events TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.system_events TO service_role;
CREATE OR REPLACE FUNCTION public.resolve_system_event(
  p_event_id uuid,
  p_resolution_note text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_role text;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  SELECT role INTO v_role
  FROM public.company_profiles
  WHERE id = v_user;
  IF v_role IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'admin_required' USING ERRCODE = '42501';
  END IF;
  UPDATE public.system_events
  SET resolved = true,
      resolved_by = v_user,
      resolved_at = now(),
      resolution_note = left(NULLIF(trim(p_resolution_note), ''), 2000)
  WHERE id = p_event_id AND resolved = false;
  RETURN FOUND;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.resolve_system_event(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resolve_system_event(uuid, text) TO authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.video_generations FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.video_generations TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.video_generations TO service_role;
DROP POLICY IF EXISTS "insert_own_video_gens" ON public.video_generations;
DROP POLICY IF EXISTS "update_own_video_gens" ON public.video_generations;
DROP POLICY IF EXISTS "delete_own_video_gens" ON public.video_generations;
CREATE OR REPLACE FUNCTION public.start_video_generation(
  p_user_id uuid,
  p_campaign_id uuid,
  p_duration_seconds integer,
  p_credits_cost integer
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_generation_id uuid;
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service_role_required' USING ERRCODE = '42501';
  END IF;
  IF p_user_id IS NULL OR p_campaign_id IS NULL
     OR p_duration_seconds NOT IN (4, 6, 8)
     OR p_credits_cost IS NULL OR p_credits_cost < 1 THEN
    RAISE EXCEPTION 'invalid_video_generation_request' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));
  IF NOT EXISTS (
    SELECT 1 FROM public.influencer_campaigns
    WHERE id = p_campaign_id AND user_id = p_user_id AND status = 'completed'
  ) THEN
    RAISE EXCEPTION 'approved_campaign_required' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.video_generations
    WHERE user_id = p_user_id AND status = 'processing'
  ) THEN
    RAISE EXCEPTION 'active_video_generation' USING ERRCODE = '23505';
  END IF;
  UPDATE public.company_profiles
  SET credits = credits - p_credits_cost
  WHERE id = p_user_id AND credits >= p_credits_cost;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'insufficient_video_credits' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO public.video_generations (
    user_id, campaign_id, duration_seconds, credits_cost, status
  ) VALUES (
    p_user_id, p_campaign_id, p_duration_seconds, p_credits_cost, 'processing'
  ) RETURNING id INTO v_generation_id;
  RETURN v_generation_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.start_video_generation(uuid, uuid, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.start_video_generation(uuid, uuid, integer, integer) TO service_role;
CREATE OR REPLACE FUNCTION public.fail_video_generation_and_refund(
  p_generation_id uuid,
  p_error_message text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_credits_cost integer;
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service_role_required' USING ERRCODE = '42501';
  END IF;
  UPDATE public.video_generations
  SET status = 'failed',
      error_message = left(coalesce(nullif(trim(p_error_message), ''), 'A geração do vídeo falhou.'), 2000),
      updated_at = now()
  WHERE id = p_generation_id AND status = 'processing'
  RETURNING user_id, credits_cost INTO v_user_id, v_credits_cost;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  UPDATE public.company_profiles
  SET credits = credits + v_credits_cost
  WHERE id = v_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'profile_missing_during_video_refund' USING ERRCODE = '23503';
  END IF;
  RETURN true;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.fail_video_generation_and_refund(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fail_video_generation_and_refund(uuid, text) TO service_role;
CREATE TABLE IF NOT EXISTS public.whatsapp_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE,
  instance_name text NOT NULL,
  phone_number text,
  status text NOT NULL DEFAULT 'disconnected' CHECK (status IN ('disconnected', 'connecting', 'connected', 'error')),
  provider text NOT NULL DEFAULT 'evolution',
  last_error text,
  connected_at timestamptz,
  last_checked_at timestamptz,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT whatsapp_connections_instance_name_format CHECK (instance_name ~ '^[a-zA-Z0-9][a-zA-Z0-9_-]{2,60}$')
);
CREATE UNIQUE INDEX IF NOT EXISTS whatsapp_connections_instance_unique
  ON public.whatsapp_connections(instance_name);
CREATE UNIQUE INDEX IF NOT EXISTS whatsapp_connections_phone_active_unique
  ON public.whatsapp_connections(phone_number)
  WHERE phone_number IS NOT NULL AND status IN ('connecting', 'connected');
ALTER TABLE public.whatsapp_connections ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.whatsapp_connections TO authenticated;
GRANT ALL ON public.whatsapp_connections TO service_role;
DROP POLICY IF EXISTS "whatsapp_connections_select_own" ON public.whatsapp_connections;
CREATE POLICY "whatsapp_connections_select_own" ON public.whatsapp_connections
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "whatsapp_connections_insert_own" ON public.whatsapp_connections;
CREATE POLICY "whatsapp_connections_insert_own" ON public.whatsapp_connections
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "whatsapp_connections_update_own" ON public.whatsapp_connections;
CREATE POLICY "whatsapp_connections_update_own" ON public.whatsapp_connections
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "whatsapp_connections_delete_own" ON public.whatsapp_connections;
CREATE POLICY "whatsapp_connections_delete_own" ON public.whatsapp_connections
  FOR DELETE TO authenticated USING (auth.uid() = user_id);
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated, service_role;