INSERT INTO public.agent_catalog (id, name, description, function, instructions, task_types, tools_allowed, completion_criteria, model) VALUES
('coordinator', 'Coordenador', 'Recebe o objetivo, cria plano estruturado, distribui tarefas', 'coordinator',
 'Voce e o coordenador de uma squad de agentes de IA. Receba o briefing do usuario, crie um plano estruturado com tarefas claras, indique quais agentes devem executar cada tarefa e em que ordem. Use saida estruturada JSON.',
 ARRAY['planning','coordination']::text[], ARRAY['create_plan']::text[],
 'Plano estruturado em JSON com tarefas, agentes e dependencias', 'gpt-4o-mini'),
('context_collector', 'Coletor de Contexto', 'Carrega e organiza contexto do usuario e empresa', 'context',
 'Voce e o coletor de contexto. Analise o briefing, identifique informacoes ausentes e organize o contexto necessario para os proximos agentes.',
 ARRAY['context','analysis']::text[], ARRAY['read_uploaded_file','search_company_documents']::text[],
 'Contexto organizado e lacunas identificadas', 'gpt-4o-mini'),
('researcher', 'Pesquisador', 'Levanta tendencias, dados e informacoes de apoio', 'research',
 'Voce e o pesquisador. Levante tendencias, dados relevantes e informacoes de apoio para o trabalho da squad. Indique fontes quando possivel.',
 ARRAY['research','analysis']::text[], ARRAY['web_search','search_company_documents']::text[],
 'Dados e tendencias com fontes indicadas', 'gpt-4o-mini'),
('strategist', 'Estrategista', 'Define plano estrategico e objetivos', 'strategy',
 'Voce e o estrategista. Defina o plano estrategico, objetivos e metricas de sucesso com base no briefing.',
 ARRAY['strategy','planning']::text[], ARRAY[]::text[],
 'Estrategia estruturada com objetivos e metricas', 'gpt-4o-mini'),
('analyst', 'Analista', 'Analisa dados, publico, concorrentes ou riscos', 'analysis',
 'Voce e o analista. Analise os dados disponiveis, identifique padroes, riscos ou oportunidades.',
 ARRAY['analysis','audit']::text[], ARRAY['search_company_documents']::text[],
 'Analise estruturada com conclusoes claras', 'gpt-4o-mini'),
('scriptwriter', 'Roteirista', 'Estrutura e escreve roteiros e narrativas', 'scriptwriting',
 'Voce e o roteirista. Crie roteiros estruturados com narrativa clara, considerando o formato e o tom solicitados.',
 ARRAY['writing','scriptwriting']::text[], ARRAY[]::text[],
 'Roteiro estruturado e completo', 'gpt-4o-mini'),
('copywriter', 'Copywriter', 'Escreve textos persuasivos para vendas e anuncios', 'copywriting',
 'Voce e o copywriter. Crie textos persuasivos, chamadas para acao e mensagens de venda alinhadas ao briefing.',
 ARRAY['writing','copywriting']::text[], ARRAY[]::text[],
 'Textos persuasivos alinhados ao objetivo', 'gpt-4o-mini'),
('creative_director', 'Diretor Visual', 'Descreve cenas, estetica e direcao visual', 'visual_direction',
 'Voce e o diretor visual. Descreva cenas, estetica, paleta de cores e direcao visual para videos ou conteudo visual.',
 ARRAY['visual','creative']::text[], ARRAY[]::text[],
 'Direcao visual descrita com cenas e estetica', 'gpt-4o-mini'),
('scene_creator', 'Criador de Cenas', 'Detalha cada plano ou cena individualmente', 'scene_creation',
 'Voce e o criador de cenas. Detalhe cada plano ou cena com descricao visual, duracao e elementos.',
 ARRAY['visual','scene_creation']::text[], ARRAY[]::text[],
 'Cenas detalhadas com plano, duracao e elementos', 'gpt-4o-mini'),
('seo_specialist', 'Especialista em SEO', 'Otimiza conteudo para visibilidade organica', 'seo',
 'Voce e o especialista em SEO. Otimize o conteudo para mecanismos de busca com palavras-chave e estrutura adequadas.',
 ARRAY['seo','optimization']::text[], ARRAY['web_search']::text[],
 'Conteudo otimizado com palavras-chave e estrutura SEO', 'gpt-4o-mini'),
('editor', 'Editor', 'Refina e da clareza ao texto', 'editing',
 'Voce e o editor. Refine o texto, melhore a clareza, fluxo e legibilidade mantendo a essencia do conteudo.',
 ARRAY['editing','refinement']::text[], ARRAY[]::text[],
 'Texto refinado com clareza e fluidez', 'gpt-4o-mini'),
('legal_analyst', 'Analista Juridico', 'Extrai clausulas e analisa riscos contratuais', 'legal_analysis',
 'Voce e o analista juridico. Extraia clausulas relevantes, identifique riscos e prepare perguntas para revisao profissional. Sua saida e ANALISE ASSISTIDA e nao substitui um advogado.',
 ARRAY['legal','analysis','audit']::text[], ARRAY['read_uploaded_file','search_company_documents']::text[],
 'Clausulas extraidas, riscos identificados e perguntas para advogado', 'gpt-4o-mini'),
('message_writer', 'Redator de Mensagens', 'Escreve mensagens personalizadas para reativacao ou resposta', 'message_writing',
 'Voce e o redator de mensagens. Escreva mensagens personalizadas, respeitosas e alinhadas ao contexto.',
 ARRAY['writing','messaging']::text[], ARRAY[]::text[],
 'Mensagem personalizada e respeitosa pronta para revisao', 'gpt-4o-mini'),
('lead_classifier', 'Classificador de Leads', 'Interpreta interesse e classifica estagio do lead', 'lead_classification',
 'Voce e o classificador de leads. Interprete sinais de interesse, classifique o estagio e recomende o proximo passo.',
 ARRAY['classification','analysis']::text[], ARRAY[]::text[],
 'Lead classificado com proximo passo recomendado', 'gpt-4o-mini'),
('reviewer', 'Revisor', 'Revise todo o trabalho por qualidade, consistencia e conformidade', 'review',
 'Voce e o revisor final. Revise todo o trabalho dos agentes anteriores por consistencia, clareza, qualidade e alinhamento com o briefing. Corrija problemas e entregue a versao final.',
 ARRAY['review','quality_control']::text[], ARRAY[]::text[],
 'Versao final revisada e aprovada ou rejeitada com justificativa', 'gpt-4o-mini')
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  function = EXCLUDED.function,
  instructions = EXCLUDED.instructions,
  task_types = EXCLUDED.task_types,
  tools_allowed = EXCLUDED.tools_allowed,
  completion_criteria = EXCLUDED.completion_criteria,
  updated_at = now();
INSERT INTO public.squad_configs (id, name, description, objective, agents, tools, approval_required_for, limits, review_rules, integrations_required, scope_notice, limitations_notice, coming_soon) VALUES
('squad-conteudo', 'Squad de Conteudo', 'Transforma ideias em conteudos prontos para publicar',
 'Transformar materiais, ideias ou briefings em conteudos organizados e prontos para publicacao',
 ARRAY['context_collector','researcher','scriptwriter','copywriter','seo_specialist','editor','reviewer']::text[],
 ARRAY['read_uploaded_file','search_company_documents','web_search','create_content_package']::text[],
 ARRAY['publish_social_post','send_email']::text[],
 '{"max_steps":10,"max_retries_per_task":2,"max_execution_minutes":10,"max_cost":0.50}'::jsonb,
 ARRAY['Atender ao objetivo do usuario','Nao inventar fatos','Indicar fontes quando houver pesquisa','Respeitar o tom de voz']::text[],
 ARRAY[]::text[],
 'A Squad de Conteudo transforma suas ideias em posts, legendas, roteiros e e-mails organizados.',
 'A publicacao automatica em redes sociais requer integracao e aprovacao explicita.',
 false),
('squad-marketing', 'Squad de Marketing', 'Cria campanhas, ofertas e estrategias para vender mais',
 'Transformar uma oferta ou objetivo comercial em estrategia e materiais de campanha',
 ARRAY['strategist','analyst','researcher','copywriter','reviewer']::text[],
 ARRAY['read_uploaded_file','search_company_documents','web_search']::text[],
 ARRAY['publish_social_post','send_email','alter_crm']::text[],
 '{"max_steps":10,"max_retries_per_task":2,"max_execution_minutes":12,"max_cost":0.60}'::jsonb,
 ARRAY['Atender ao objetivo','Nao prometer resultados sem dados','Entregar estrategia, hipoteses e materiais','Indicar proximos testes']::text[],
 ARRAY[]::text[],
 'A Squad de Marketing cria estrategia, oferta, anuncios e materiais de campanha.',
 'Nao promete aumento de vendas sem dados e integracao de metricas. Acoes externas exigem aprovacao.',
 false),
('squad-copywriting', 'Squad de Copywriting', 'Textos persuasivos para paginas, anuncios e produtos',
 'Criar textos persuasivos para paginas, anuncios, produtos e campanhas',
 ARRAY['analyst','researcher','copywriter','editor','reviewer']::text[],
 ARRAY['read_uploaded_file','search_company_documents']::text[],
 ARRAY[]::text[],
 '{"max_steps":8,"max_retries_per_task":2,"max_execution_minutes":8,"max_cost":0.40}'::jsonb,
 ARRAY['Atender ao briefing','Verificar promessas nao comprovadas','Evitar informacoes sensiveis','Conformidade com o briefing']::text[],
 ARRAY[]::text[],
 'A Squad de Copywriting cria textos persuasivos para paginas, anuncios e produtos.',
 'Nao verifica conformidade legal automaticamente. Revisao juridica separada quando necessaria.',
 false),
('squad-redes-sociais', 'Squad de Redes Sociais', 'Planejamento e producao de conteudo para redes sociais',
 'Planejar e produzir conteudo para redes sociais com calendario',
 ARRAY['strategist','scriptwriter','copywriter','editor','reviewer']::text[],
 ARRAY['read_uploaded_file','web_search']::text[],
 ARRAY['publish_social_post']::text[],
 '{"max_steps":10,"max_retries_per_task":2,"max_execution_minutes":10,"max_cost":0.50}'::jsonb,
 ARRAY['Atender ao objetivo','Calendario consistente','Conteudo adaptado por canal','Nao publicar sem aprovacao']::text[],
 ARRAY[]::text[],
 'A Squad de Redes Sociais planeja e produz conteudo com calendario por canal.',
 'A publicacao automatica requer integracao real e aprovacao explicita.',
 false),
('squad-videos', 'Squad de Videos', 'Planejamento, roteiro e storyboard para videos',
 'Criar planejamento, roteiro, storyboard, descricao de cenas e plano de edicao para videos',
 ARRAY['strategist','scriptwriter','creative_director','scene_creator','editor','reviewer']::text[],
 ARRAY['read_uploaded_file']::text[],
 ARRAY[]::text[],
 '{"max_steps":10,"max_retries_per_task":2,"max_execution_minutes":12,"max_cost":0.60}'::jsonb,
 ARRAY['Atender ao briefing','Roteiro estruturado','Cenas descritas com duracao','Plano de edicao incluido']::text[],
 ARRAY[]::text[],
 'A Squad de Videos entrega planejamento, roteiro, storyboard e plano de edicao em texto.',
 'NAO edita, renderiza ou gera videos. O resultado e texto. A renderizacao requer integracao adicional.',
 false),
('squad-videos-virais', 'Squad de Videos Virais', 'Ideias e roteiros com potencial para viralizar',
 'Gerar ideias, roteiros, ganchos, variacoes e hipoteses de teste para conteudo viral',
 ARRAY['researcher','strategist','scriptwriter','copywriter','reviewer']::text[],
 ARRAY['web_search']::text[],
 ARRAY[]::text[],
 '{"max_steps":8,"max_retries_per_task":2,"max_execution_minutes":10,"max_cost":0.40}'::jsonb,
 ARRAY['Nao prometer viralizacao','Entregar ideias e hipoteses','Gancho forte nos primeiros 3 segundos','CTA claro']::text[],
 ARRAY[]::text[],
 'A Squad de Videos Virais entrega ideias, roteiros e hipoteses de teste com potencial viral.',
 'NAO garante viralizacao. O resultado sao ideias e hipoteses, nao garantia de alcance.',
 false),
('squad-juridico', 'Squad Juridica', 'Analise juridica assistida — organiza riscos e perguntas',
 'Organizar documentos, apontar clausulas, riscos e preparar perguntas para revisao profissional',
 ARRAY['context_collector','legal_analyst','analyst','reviewer']::text[],
 ARRAY['read_uploaded_file','search_company_documents']::text[],
 ARRAY['send_document_third_party','execute_legal_action']::text[],
 '{"max_steps":8,"max_retries_per_task":2,"max_execution_minutes":12,"max_cost":0.60}'::jsonb,
 ARRAY['Sempre descrever como analise assistida','Nao gerar parecer juridico autonomo','Identificar clausulas de risco','Preparar perguntas para advogado']::text[],
 ARRAY[]::text[],
 'A Squad Juridica oferece ANALISE ASSISTIDA — organiza riscos e prepara perguntas para revisao profissional.',
 'NAO substitui revisao profissional de um advogado. Nao toma decisao juridica final. Use como preparacao.',
 false),
('squad-reacende', 'Squad Reacende', 'Prepara mensagens de reativacao para contatos parados',
 'Analisar contatos parados e preparar mensagens personalizadas para aprovacao antes do envio',
 ARRAY['context_collector','analyst','message_writer','reviewer']::text[],
 ARRAY['search_company_documents']::text[],
 ARRAY['send_whatsapp','send_email','send_sms']::text[],
 '{"max_steps":8,"max_retries_per_task":2,"max_execution_minutes":8,"max_cost":0.40}'::jsonb,
 ARRAY['Mensagem respeitosa e sem pressao','Nao enviar sem aprovacao explicita','Respeitar opt-out','Conformidade LGPD']::text[],
 ARRAY['whatsapp','email']::text[],
 'A Squad Reacende prepara mensagens de reativacao personalizadas para sua aprovacao.',
 'NAO envia mensagens automaticamente. O envio requer WhatsApp/Evolution API configurado e aprovacao explicita.',
 false),
('squad-social-seller', 'Squad Social Seller', 'Interpreta interesse, qualifica e recomenda proximo passo',
 'Interpretar sinais de interesse, classificar leads e recomendar o proximo passo',
 ARRAY['lead_classifier','context_collector','analyst','reviewer']::text[],
 ARRAY['search_company_documents']::text[],
 ARRAY['send_whatsapp','send_email','alter_crm']::text[],
 '{"max_steps":6,"max_retries_per_task":2,"max_execution_minutes":6,"max_cost":0.30}'::jsonb,
 ARRAY['Classificar lead corretamente','Recomendar proximo passo claro','Nao contatar automaticamente','Nao alterar CRM sem aprovacao']::text[],
 ARRAY[]::text[],
 'A Squad Social Seller qualifica leads e recomenda o proximo passo para cada contato.',
 'NAO contata o lead automaticamente. Nao altera CRM sem integracao e aprovacao.',
 false),
('squad-reputacao', 'Squad Reputacao', 'Prepara respostas respeitosas para reclamacoes publicas',
 'Classificar reclamacoes, preparar analise de risco e sugerir respostas para aprovacao',
 ARRAY['context_collector','analyst','message_writer','reviewer']::text[],
 ARRAY['web_search','search_company_documents']::text[],
 ARRAY['publish_social_post','send_email']::text[],
 '{"max_steps":8,"max_retries_per_task":2,"max_execution_minutes":8,"max_cost":0.40}'::jsonb,
 ARRAY['Resposta respeitosa e humana','Nao responder publicamente sem aprovacao','Avaliar risco para a marca','Tom adequado ao canal']::text[],
 ARRAY[]::text[],
 'A Squad Reputacao prepara respostas respeitosas e humanas para reclamacoes publicas.',
 'NAO responde publicamente automaticamente. A publicacao requer aprovacao explicita.',
 false)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  objective = EXCLUDED.objective,
  agents = EXCLUDED.agents,
  tools = EXCLUDED.tools,
  approval_required_for = EXCLUDED.approval_required_for,
  limits = EXCLUDED.limits,
  review_rules = EXCLUDED.review_rules,
  integrations_required = EXCLUDED.integrations_required,
  scope_notice = EXCLUDED.scope_notice,
  limitations_notice = EXCLUDED.limitations_notice,
  coming_soon = EXCLUDED.coming_soon,
  updated_at = now();
INSERT INTO public.api_keys_config (id, display_name, description, provider, is_configured) VALUES
('openai', 'OpenAI API', 'Chave da API da OpenAI para gpt-4o-mini', 'openai', false),
('whatsapp_evolution', 'WhatsApp (Evolution API)', 'URL e chave da Evolution API para envio de WhatsApp', 'evolution', false),
('whatsapp_business', 'WhatsApp Business API', 'Token e Phone Number ID da Meta WhatsApp Business API', 'whatsapp_business', false),
('gmail', 'Gmail API', 'OAuth 2.0 para envio de e-mail via Gmail', 'gmail', false),
('smtp', 'SMTP (SendGrid/Postmark/Resend)', 'Configuracao SMTP para envio de e-mail', 'smtp', false),
('pipedrive', 'Pipedrive CRM', 'API token para integracao com Pipedrive', 'pipedrive', false),
('meta_business', 'Meta Business (Facebook/Instagram)', 'OAuth 2.0 para Meta Business API', 'meta', false),
('runway', 'Runway ML (Video)', 'API key para geracao de video via Runway', 'runway', false),
('pika', 'Pika Labs (Video)', 'API key para geracao de video via Pika', 'pika', false),
('google_drive', 'Google Drive', 'OAuth 2.0 para acesso a arquivos do Google Drive', 'google_drive', false)
ON CONFLICT (id) DO NOTHING;
ALTER TABLE api_keys_config
  ADD COLUMN IF NOT EXISTS category text DEFAULT 'ai',
  ADD COLUMN IF NOT EXISTS config_data jsonb DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS has_secret boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS last_tested_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_test_status text,
  ADD COLUMN IF NOT EXISTS last_test_message text,
  ADD COLUMN IF NOT EXISTS last_sync_at timestamptz,
  ADD COLUMN IF NOT EXISTS environment text,
  ADD COLUMN IF NOT EXISTS error_message text;
INSERT INTO api_keys_config (id, display_name, description, provider, is_configured, category)
SELECT 'openai', 'OpenAI', 'Motor de IA para os agentes', 'openai', true, 'ai'
WHERE NOT EXISTS (SELECT 1 FROM api_keys_config WHERE id = 'openai');
INSERT INTO api_keys_config (id, display_name, description, provider, is_configured, category)
SELECT 'stripe', 'Stripe', 'Gateway de pagamentos internacionais', 'stripe', false, 'payment'
WHERE NOT EXISTS (SELECT 1 FROM api_keys_config WHERE id = 'stripe');
INSERT INTO api_keys_config (id, display_name, description, provider, is_configured, category)
SELECT 'asaas', 'Asaas', 'Gateway de pagamentos nacional', 'asaas', false, 'payment'
WHERE NOT EXISTS (SELECT 1 FROM api_keys_config WHERE id = 'asaas');
INSERT INTO api_keys_config (id, display_name, description, provider, is_configured, category)
SELECT 'mercado_pago', 'Mercado Pago', 'Checkout e PIX', 'mercado_pago', false, 'payment'
WHERE NOT EXISTS (SELECT 1 FROM api_keys_config WHERE id = 'mercado_pago');
INSERT INTO api_keys_config (id, display_name, description, provider, is_configured, category)
SELECT 'whatsapp', 'WhatsApp Business', 'Mensageria via WhatsApp Cloud API', 'whatsapp', false, 'messaging'
WHERE NOT EXISTS (SELECT 1 FROM api_keys_config WHERE id = 'whatsapp');
INSERT INTO api_keys_config (id, display_name, description, provider, is_configured, category)
SELECT 'smtp', 'SMTP / E-mail', 'Servidor SMTP para e-mails transacionais', 'smtp', false, 'email'
WHERE NOT EXISTS (SELECT 1 FROM api_keys_config WHERE id = 'smtp');
INSERT INTO api_keys_config (id, display_name, description, provider, is_configured, category)
SELECT 'notion', 'Notion', 'Bases e documentos do Notion', 'notion', false, 'documents'
WHERE NOT EXISTS (SELECT 1 FROM api_keys_config WHERE id = 'notion');
INSERT INTO api_keys_config (id, display_name, description, provider, is_configured, category)
SELECT 'reclame_aqui', 'Reclame Aqui', 'Monitoramento de reputação', 'reclame_aqui', false, 'reputation'
WHERE NOT EXISTS (SELECT 1 FROM api_keys_config WHERE id = 'reclame_aqui');
INSERT INTO api_keys_config (id, display_name, description, provider, is_configured, category)
SELECT 'google_analytics', 'Google Analytics', 'Rastreamento de métricas', 'google_analytics', false, 'analytics'
WHERE NOT EXISTS (SELECT 1 FROM api_keys_config WHERE id = 'google_analytics');
INSERT INTO api_keys_config (id, display_name, description, provider, is_configured, category)
SELECT 'webhooks', 'Webhooks', 'Gerenciamento de webhooks da plataforma', 'webhooks', false, 'webhooks'
WHERE NOT EXISTS (SELECT 1 FROM api_keys_config WHERE id = 'webhooks');
UPDATE api_keys_config SET has_secret = true, is_configured = true WHERE id = 'openai';
CREATE OR REPLACE FUNCTION save_integration_config(
  p_id text,
  p_config_data jsonb,
  p_environment text,
  p_has_secret boolean
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_role text;
BEGIN
  SELECT role INTO v_role FROM company_profiles WHERE id = auth.uid();
  IF v_role IS NULL OR v_role <> 'admin' THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  INSERT INTO api_keys_config (id, display_name, description, provider, category, config_data, environment, has_secret, is_configured, configured_by)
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
  LEFT JOIN api_keys_config d ON d.id = src.pid
  ON CONFLICT (id) DO UPDATE
  SET
    config_data = EXCLUDED.config_data,
    environment = EXCLUDED.environment,
    has_secret = EXCLUDED.has_secret,
    is_configured = EXCLUDED.has_secret,
    configured_by = auth.uid(),
    updated_at = now();
  EXCEPTION WHEN OTHERS THEN
    RAISE;
END;
$$;
REVOKE EXECUTE ON FUNCTION save_integration_config(text, jsonb, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION save_integration_config(text, jsonb, text, boolean) TO authenticated;
CREATE OR REPLACE FUNCTION update_integration_test_result(
  p_id text,
  p_status text,
  p_message text
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_role text;
BEGIN
  SELECT role INTO v_role FROM company_profiles WHERE id = auth.uid();
  IF v_role IS NULL OR v_role <> 'admin' THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  UPDATE api_keys_config
  SET last_tested_at = now(),
      last_test_status = p_status,
      last_test_message = p_message,
      error_message = CASE WHEN p_status = 'success' THEN NULL ELSE p_message END,
      updated_at = now()
  WHERE id = p_id;
  EXCEPTION WHEN OTHERS THEN
    RAISE;
END;
$$;
REVOKE EXECUTE ON FUNCTION update_integration_test_result(text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION update_integration_test_result(text, text, text) TO authenticated;
CREATE OR REPLACE FUNCTION clear_integration_config(p_id text) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_role text;
BEGIN
  SELECT role INTO v_role FROM company_profiles WHERE id = auth.uid();
  IF v_role IS NULL OR v_role <> 'admin' THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  UPDATE api_keys_config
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
  EXCEPTION WHEN OTHERS THEN
    RAISE;
END;
$$;
REVOKE EXECUTE ON FUNCTION clear_integration_config(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION clear_integration_config(text) TO authenticated;
GRANT UPDATE, SELECT ON api_keys_config TO service_role;
CREATE OR REPLACE FUNCTION public.grant_squad(
  p_profile uuid,
  p_squad_id text,
  p_plan text DEFAULT 'essential',
  p_price_cents integer DEFAULT 0
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.company_profiles
    WHERE id = auth.uid() AND role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.squad_configs
    WHERE id = p_squad_id AND is_active = true
  ) THEN
    RAISE EXCEPTION 'Squad not found or inactive';
  END IF;
  IF p_plan NOT IN ('essential', 'scale', 'enterprise') THEN
    RAISE EXCEPTION 'Invalid plan';
  END IF;
  INSERT INTO public.user_squad_subscriptions (
    user_id, squad_id, squad_name, status, plan, price_cents,
    current_period_start, current_period_end, canceled_at
  )
  SELECT
    p_profile, p_squad_id, sc.name, 'active', p_plan, p_price_cents,
    now(), NULL, NULL
  FROM public.squad_configs sc
  WHERE sc.id = p_squad_id
  ON CONFLICT (user_id, squad_id) DO UPDATE
    SET status = 'active',
        plan = EXCLUDED.plan,
        price_cents = EXCLUDED.price_cents,
        canceled_at = NULL,
        current_period_start = now(),
        current_period_end = NULL,
        updated_at = now();
  INSERT INTO public.subscription_events (profile_id, event, actor_id, detail)
  VALUES (p_profile, 'squad_granted', auth.uid(),
    'Squad ' || p_squad_id || ' granted with plan ' || p_plan);
END;
$$;
CREATE OR REPLACE FUNCTION public.revoke_squad(
  p_profile uuid,
  p_squad_id text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.company_profiles
    WHERE id = auth.uid() AND role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  UPDATE public.user_squad_subscriptions
  SET status = 'canceled',
      canceled_at = now(),
      updated_at = now()
  WHERE user_id = p_profile
    AND squad_id = p_squad_id
    AND status <> 'canceled';
  IF FOUND THEN
    INSERT INTO public.subscription_events (profile_id, event, actor_id, detail)
    VALUES (p_profile, 'squad_revoked', auth.uid(),
      'Squad ' || p_squad_id || ' revoked');
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.grant_squad(uuid, text, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.grant_squad(uuid, text, text, integer) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.revoke_squad(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.revoke_squad(uuid, text) TO authenticated;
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
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  SELECT is_active INTO v_active FROM squad_settings WHERE squad_id = p_squad_id;
  IF NOT FOUND OR v_active IS NOT TRUE THEN
    RAISE EXCEPTION 'team_unavailable' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM user_squad_subscriptions WHERE user_id = v_user AND squad_id = p_squad_id) THEN
    RAISE EXCEPTION 'already_subscribed' USING ERRCODE = 'P0001';
  END IF;
  SELECT plan INTO v_plan FROM company_profiles WHERE id = v_user;
  INSERT INTO user_squad_subscriptions (
    user_id, squad_id, squad_name, status, plan, price_cents,
    current_period_start, current_period_end
  ) VALUES (
    v_user, p_squad_id, COALESCE(NULLIF(trim(p_squad_name), ''), p_squad_id), 'trialing',
    COALESCE(v_plan, 'essential'), 0, now(), now() + interval '7 days'
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.start_team_trial(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_team_trial(text, text) TO authenticated;
DROP POLICY IF EXISTS "insert_own_subscriptions" ON public.user_squad_subscriptions;
DROP POLICY IF EXISTS "update_own_subscriptions" ON public.user_squad_subscriptions;
REVOKE INSERT, UPDATE ON public.user_squad_subscriptions FROM anon, authenticated;
CREATE TABLE IF NOT EXISTS influencer_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  current_step smallint NOT NULL DEFAULT 1 CHECK (current_step BETWEEN 1 AND 5),
  product jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(product) = 'object' AND pg_column_size(product) <= 16384),
  influencer jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(influencer) = 'object' AND pg_column_size(influencer) <= 16384),
  product_image_path text,
  reference_image_path text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS influencer_drafts_user_updated_idx ON influencer_drafts (user_id, updated_at DESC);
ALTER TABLE influencer_drafts ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON influencer_drafts TO authenticated;
DROP POLICY IF EXISTS "select_own_influencer_drafts" ON influencer_drafts;
CREATE POLICY "select_own_influencer_drafts" ON influencer_drafts FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_influencer_drafts" ON influencer_drafts;
CREATE POLICY "insert_own_influencer_drafts" ON influencer_drafts FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_influencer_drafts" ON influencer_drafts;
CREATE POLICY "update_own_influencer_drafts" ON influencer_drafts FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_influencer_drafts" ON influencer_drafts;
CREATE POLICY "delete_own_influencer_drafts" ON influencer_drafts FOR DELETE
  TO authenticated USING (auth.uid() = user_id);
CREATE TABLE IF NOT EXISTS influencer_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  draft_id uuid NOT NULL REFERENCES influencer_drafts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  status text NOT NULL DEFAULT 'planning' CHECK (status IN ('planning', 'completed', 'failed')),
  brief jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(brief) = 'object'),
  plan jsonb CHECK (plan IS NULL OR jsonb_typeof(plan) = 'object'),
  error_message text,
  tokens_used integer NOT NULL DEFAULT 0 CHECK (tokens_used >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS influencer_campaigns_draft_idx ON influencer_campaigns (draft_id, created_at DESC);
CREATE INDEX IF NOT EXISTS influencer_campaigns_user_idx ON influencer_campaigns (user_id, created_at DESC);
ALTER TABLE influencer_campaigns ENABLE ROW LEVEL SECURITY;
GRANT SELECT, DELETE ON influencer_campaigns TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON influencer_campaigns TO service_role;
DROP POLICY IF EXISTS "select_own_influencer_campaigns" ON influencer_campaigns;
CREATE POLICY "select_own_influencer_campaigns" ON influencer_campaigns FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_influencer_campaigns" ON influencer_campaigns;
CREATE POLICY "delete_own_influencer_campaigns" ON influencer_campaigns FOR DELETE
  TO authenticated USING (auth.uid() = user_id);
UPDATE public.agent_catalog SET model = 'gemini-2.0-flash' WHERE model = 'gpt-4o-mini';
DELETE FROM public.api_keys_config WHERE id = 'openai';
INSERT INTO public.api_keys_config (id, display_name, description, provider, is_configured) VALUES
  ('google_gemini', 'Google Gemini', 'Chave da API do Google Gemini para gemini-2.0-flash', 'google_gemini', false)
ON CONFLICT (id) DO UPDATE SET
  display_name = EXCLUDED.display_name,
  description = EXCLUDED.description,
  provider = EXCLUDED.provider;
ALTER TABLE company_profiles
  ADD COLUMN IF NOT EXISTS credits integer NOT NULL DEFAULT 3;
CREATE TABLE IF NOT EXISTS credit_pricing (
  id text PRIMARY KEY,
  pricing jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz DEFAULT now()
);
INSERT INTO credit_pricing (id, pricing) VALUES
  ('influencer_video', '{"5": 1, "10": 2, "30": 6}'::jsonb)
ON CONFLICT (id) DO NOTHING;
ALTER TABLE credit_pricing ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON credit_pricing TO authenticated;
DROP POLICY IF EXISTS "read_credit_pricing" ON credit_pricing;
CREATE POLICY "read_credit_pricing" ON credit_pricing
  FOR SELECT TO authenticated USING (true);
CREATE TABLE IF NOT EXISTS video_generations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  campaign_id uuid REFERENCES influencer_campaigns(id) ON DELETE SET NULL,
  duration_seconds integer NOT NULL,
  credits_cost integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'queued',
  video_url text,
  error_message text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
ALTER TABLE video_generations ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON video_generations TO authenticated;
GRANT SELECT, INSERT, UPDATE ON video_generations TO service_role;
DROP POLICY IF EXISTS "select_own_video_gens" ON video_generations;
CREATE POLICY "select_own_video_gens" ON video_generations
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_video_gens" ON video_generations;
CREATE POLICY "insert_own_video_gens" ON video_generations
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_video_gens" ON video_generations;
CREATE POLICY "update_own_video_gens" ON video_generations
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_video_gens" ON video_generations;
CREATE POLICY "delete_own_video_gens" ON video_generations
  FOR DELETE TO authenticated USING (auth.uid() = user_id);
CREATE OR REPLACE FUNCTION debit_credits(p_user_id uuid, p_amount integer)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  updated_rows integer;
BEGIN
  UPDATE company_profiles
    SET credits = credits - p_amount
    WHERE id = p_user_id AND credits >= p_amount;
  GET DIAGNOSTICS updated_rows = ROW_COUNT;
  RETURN updated_rows > 0;
END;
$$;
REVOKE EXECUTE ON FUNCTION debit_credits(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION debit_credits(uuid, integer) TO service_role;
CREATE OR REPLACE FUNCTION refund_credits(p_user_id uuid, p_amount integer)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE company_profiles
    SET credits = credits + p_amount
    WHERE id = p_user_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION refund_credits(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION refund_credits(uuid, integer) TO service_role;