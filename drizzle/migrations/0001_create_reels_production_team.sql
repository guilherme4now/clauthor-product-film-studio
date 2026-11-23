CREATE TABLE public.reels_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'Reels',
  duration_seconds integer NOT NULL DEFAULT 15 CHECK (duration_seconds BETWEEN 1 AND 180),
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reels_templates TO authenticated;
GRANT ALL ON public.reels_templates TO service_role;
ALTER TABLE public.reels_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY reels_templates_select ON public.reels_templates FOR SELECT TO authenticated USING (user_id IS NULL OR user_id = auth.uid());
CREATE POLICY reels_templates_insert ON public.reels_templates FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY reels_templates_update ON public.reels_templates FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY reels_templates_delete ON public.reels_templates FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE TABLE public.reels_brand_kits (
  user_id uuid PRIMARY KEY,
  brand_name text NOT NULL DEFAULT '',
  instagram_handle text NOT NULL DEFAULT '',
  slogan text NOT NULL DEFAULT '',
  default_cta text NOT NULL DEFAULT '',
  colors jsonb NOT NULL DEFAULT '{"primary":"#e53950","secondary":"#111111","text":"#ffffff"}'::jsonb,
  font_family text NOT NULL DEFAULT 'Sora',
  logo_path text,
  signature_path text,
  signature_text text NOT NULL DEFAULT '',
  signature_position text NOT NULL DEFAULT 'bottom-right',
  signature_size integer NOT NULL DEFAULT 18 CHECK (signature_size BETWEEN 8 AND 50),
  signature_opacity integer NOT NULL DEFAULT 85 CHECK (signature_opacity BETWEEN 10 AND 100),
  signature_margin integer NOT NULL DEFAULT 24 CHECK (signature_margin BETWEEN 0 AND 120),
  auto_apply boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reels_brand_kits TO authenticated;
GRANT ALL ON public.reels_brand_kits TO service_role;
ALTER TABLE public.reels_brand_kits ENABLE ROW LEVEL SECURITY;
CREATE POLICY reels_brand_kits_select ON public.reels_brand_kits FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY reels_brand_kits_insert ON public.reels_brand_kits FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY reels_brand_kits_update ON public.reels_brand_kits FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY reels_brand_kits_delete ON public.reels_brand_kits FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE TABLE public.reels_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  title text NOT NULL DEFAULT 'Novo Reel',
  status text NOT NULL DEFAULT 'ideia' CHECK (status IN ('ideia','referencia_encontrada','roteiro_criado','aguardando_edicao','em_edicao','aguardando_revisao','precisa_alteracao','aprovado','agendado','publicado','arquivado')),
  template_id uuid REFERENCES public.reels_templates(id) ON DELETE SET NULL,
  brief jsonb NOT NULL DEFAULT '{}'::jsonb,
  content jsonb NOT NULL DEFAULT '{}'::jsonb,
  media jsonb NOT NULL DEFAULT '{}'::jsonb,
  design jsonb NOT NULL DEFAULT '{}'::jsonb,
  caption text NOT NULL DEFAULT '',
  hashtags text[] NOT NULL DEFAULT '{}',
  selected_variation integer NOT NULL DEFAULT 0 CHECK (selected_variation BETWEEN 0 AND 2),
  duration_seconds integer NOT NULL DEFAULT 15 CHECK (duration_seconds BETWEEN 1 AND 180),
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  quality jsonb NOT NULL DEFAULT '{}'::jsonb,
  export_path text,
  cover_path text,
  export_mime_type text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reels_projects TO authenticated;
GRANT ALL ON public.reels_projects TO service_role;
ALTER TABLE public.reels_projects ENABLE ROW LEVEL SECURITY;
CREATE POLICY reels_projects_select ON public.reels_projects FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY reels_projects_insert ON public.reels_projects FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY reels_projects_update ON public.reels_projects FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY reels_projects_delete ON public.reels_projects FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE TABLE public.reels_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  project_id uuid REFERENCES public.reels_projects(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('video','image','logo','signature','cover','export')),
  path text NOT NULL,
  file_name text NOT NULL,
  mime_type text NOT NULL,
  size_bytes bigint NOT NULL DEFAULT 0,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reels_assets TO authenticated;
GRANT ALL ON public.reels_assets TO service_role;
ALTER TABLE public.reels_assets ENABLE ROW LEVEL SECURITY;
CREATE POLICY reels_assets_select ON public.reels_assets FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY reels_assets_insert ON public.reels_assets FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY reels_assets_update ON public.reels_assets FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY reels_assets_delete ON public.reels_assets FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE TABLE public.reels_references (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  url text NOT NULL,
  profile_name text NOT NULL DEFAULT '',
  reference_date date,
  theme text NOT NULL DEFAULT '',
  duration_seconds integer CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
  views_count bigint NOT NULL DEFAULT 0,
  likes_count bigint NOT NULL DEFAULT 0,
  comments_count bigint NOT NULL DEFAULT 0,
  hook text NOT NULL DEFAULT '',
  structure text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  rating integer NOT NULL DEFAULT 0 CHECK (rating BETWEEN 0 AND 5),
  status text NOT NULL DEFAULT 'salva' CHECK (status IN ('salva','analisada','arquivada')),
  analysis text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reels_references TO authenticated;
GRANT ALL ON public.reels_references TO service_role;
ALTER TABLE public.reels_references ENABLE ROW LEVEL SECURITY;
CREATE POLICY reels_references_select ON public.reels_references FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY reels_references_insert ON public.reels_references FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY reels_references_update ON public.reels_references FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY reels_references_delete ON public.reels_references FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE TABLE public.reels_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  project_id uuid REFERENCES public.reels_projects(id) ON DELETE CASCADE,
  member_name text NOT NULL,
  task text NOT NULL,
  result text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'concluido',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.reels_activities TO authenticated;
GRANT ALL ON public.reels_activities TO service_role;
ALTER TABLE public.reels_activities ENABLE ROW LEVEL SECURITY;
CREATE POLICY reels_activities_select ON public.reels_activities FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY reels_activities_insert ON public.reels_activities FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY reels_activities_delete ON public.reels_activities FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE TABLE public.reels_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  project_id uuid NOT NULL REFERENCES public.reels_projects(id) ON DELETE CASCADE,
  version integer NOT NULL,
  member_name text NOT NULL DEFAULT 'Aprovador Humano',
  comment text NOT NULL DEFAULT '',
  previous_status text NOT NULL,
  new_status text NOT NULL,
  quality jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.reels_approvals TO authenticated;
GRANT ALL ON public.reels_approvals TO service_role;
ALTER TABLE public.reels_approvals ENABLE ROW LEVEL SECURITY;
CREATE POLICY reels_approvals_select ON public.reels_approvals FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY reels_approvals_insert ON public.reels_approvals FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

CREATE INDEX reels_templates_user_idx ON public.reels_templates(user_id);
CREATE INDEX reels_projects_user_updated_idx ON public.reels_projects(user_id, updated_at DESC);
CREATE INDEX reels_assets_user_project_idx ON public.reels_assets(user_id, project_id);
CREATE INDEX reels_references_user_updated_idx ON public.reels_references(user_id, updated_at DESC);
CREATE INDEX reels_activities_user_created_idx ON public.reels_activities(user_id, created_at DESC);
CREATE INDEX reels_approvals_project_created_idx ON public.reels_approvals(project_id, created_at DESC);

CREATE TRIGGER reels_templates_updated_at BEFORE UPDATE ON public.reels_templates FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER reels_brand_kits_updated_at BEFORE UPDATE ON public.reels_brand_kits FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER reels_projects_updated_at BEFORE UPDATE ON public.reels_projects FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER reels_references_updated_at BEFORE UPDATE ON public.reels_references FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE POLICY reels_media_select_own ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'reels-media' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY reels_media_insert_own ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'reels-media' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY reels_media_update_own ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'reels-media' AND (storage.foldername(name))[1] = auth.uid()::text) WITH CHECK (bucket_id = 'reels-media' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY reels_media_delete_own ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'reels-media' AND (storage.foldername(name))[1] = auth.uid()::text);

INSERT INTO public.reels_templates (id, user_id, name, description, category, duration_seconds, config) VALUES
('10000000-0000-4000-8000-000000000001', NULL, 'Template 01', 'Vídeo principal com gancho grande no início.', 'Gancho', 15, '{"layout":"single","hookPosition":"top","captionStyle":"bold","transition":"fade","signaturePosition":"bottom-right"}'),
('10000000-0000-4000-8000-000000000002', NULL, 'Template 02', 'Vídeo com imagem de apoio no canto.', 'Dualidade', 15, '{"layout":"picture-in-picture","hookPosition":"top","captionStyle":"boxed","transition":"slide","signaturePosition":"bottom-right"}'),
('10000000-0000-4000-8000-000000000003', NULL, 'Template 03', 'Tela dividida verticalmente.', 'Dualidade', 15, '{"layout":"split-vertical","hookPosition":"top","captionStyle":"minimal","transition":"cut","signaturePosition":"bottom-right"}'),
('10000000-0000-4000-8000-000000000004', NULL, 'Template 04', 'Formato antes e depois.', 'Comparação', 15, '{"layout":"split-horizontal","hookPosition":"top","captionStyle":"boxed","transition":"wipe","signaturePosition":"bottom-right"}'),
('10000000-0000-4000-8000-000000000005', NULL, 'Template 05', 'Vídeo com legenda automática e CTA final.', 'Legenda', 20, '{"layout":"single","hookPosition":"top","captionStyle":"automatic","transition":"fade","signaturePosition":"bottom-right"}')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.agent_catalog (id, name, description, function, instructions, task_types, tools_allowed, input_schema, output_schema, completion_criteria, max_retries, model, safety_rules, prompt_version, is_active) VALUES
('reels-leader','Líder de Produção','Coordena a linha de produção de Reels.','Planejar e acompanhar a produção','Receba nicho, produto, público, objetivo, quantidade, tom, idioma, prazo e CTA. Distribua o trabalho e mantenha o status de cada Reel.',ARRAY['reels','planejamento'],ARRAY[]::text[],'{}','{}','Plano de produção completo e rastreável.',2,'google/gemini-3.8-flash','Não invente dados da marca nem promessas comerciais.',1,true),
('reels-researcher','Pesquisador de Referências','Organiza referências públicas para inspiração.','Pesquisar e catalogar referências','Use apenas referências públicas e a API oficial da Meta quando integrada. Não baixe, copie ou reutilize vídeos de terceiros sem autorização.',ARRAY['reels','pesquisa'],ARRAY[]::text[],'{}','{}','Referências catalogadas com métricas e observações.',2,'google/gemini-3.8-flash','Referências são somente para análise e inspiração.',1,true),
('reels-strategist','Estrategista de Conteúdo','Transforma padrões em ideias originais.','Analisar formatos e criar estratégia','Identifique gancho, promessa, estrutura, duração, ritmo, edição, CTA e público provável. Crie ideias originais sem copiar roteiros.',ARRAY['reels','estrategia'],ARRAY[]::text[],'{}','{}','Estratégia original vinculada ao briefing.',2,'google/gemini-3.8-flash','Não reproduza roteiros ou vídeos de referências.',1,true),
('reels-scriptwriter','Roteirista','Cria ganchos, cenas e variações.','Escrever roteiros de Reels','Crie três variações por ideia com gancho nos três primeiros segundos, textos de tela, falas, cenas, edição e CTA.',ARRAY['reels','roteiro'],ARRAY[]::text[],'{}','{}','Três roteiros originais e completos.',2,'google/gemini-3.8-flash','Não invente preços, resultados ou benefícios.',1,true),
('reels-copywriter','Copywriter','Cria legendas, hashtags e chamadas.','Escrever textos para Instagram','Produza título, legenda, hashtags, CTA e descrições nos tons educativo, emocional, direto e comercial.',ARRAY['reels','copy'],ARRAY[]::text[],'{}','{}','Quatro versões de copy prontas para publicar.',2,'google/gemini-3.8-flash','Hashtags relevantes e sem alegações inventadas.',1,true),
('reels-template-designer','Designer de Templates','Cria estruturas visuais reutilizáveis.','Desenhar templates verticais','Configure templates 9:16 com textos, fontes, cores, animações, transições, legendas, CTA, áudio, assinatura e dualidade.',ARRAY['reels','design'],ARRAY[]::text[],'{}','{}','Template vertical funcional e reutilizável.',2,'google/gemini-3.8-flash','Preserve a área segura e a legibilidade.',1,true),
('reels-duality-editor','Editor de Dualidade','Combina vídeos e imagens.','Montar composições de dualidade','Combine duas mídias em divisão vertical, horizontal ou imagem sobreposta, ajustando posição, tamanho, margens, bordas e transparência.',ARRAY['reels','edicao'],ARRAY[]::text[],'{}','{}','Composição 9:16 com as duas mídias legíveis.',2,'google/gemini-3.8-flash','Use somente arquivos enviados ou autorizados pelo usuário.',1,true),
('reels-brand-manager','Responsável pela Identidade Visual','Aplica marca e assinatura.','Manter o Brand Kit','Cadastre marca, logo, assinatura, Instagram, cores, fontes, slogan e CTA. Aplique a assinatura automaticamente ao selecionar um template.',ARRAY['reels','marca'],ARRAY[]::text[],'{}','{}','Identidade aplicada de forma consistente.',2,'google/gemini-3.8-flash','Não cubra o conteúdo principal com a assinatura.',1,true),
('reels-video-editor','Editor de Vídeo','Edita e exporta Reels verticais.','Editar mídia e exportar','Faça cortes, ajuste duração, textos, dualidade, legendas e marca-dágua. Salve rascunhos e exporte em 9:16.',ARRAY['reels','edicao'],ARRAY[]::text[],'{}','{}','Arquivo vertical exportado e projeto salvo.',2,'google/gemini-3.8-flash','Preserve os arquivos originais do usuário.',1,true),
('reels-quality-reviewer','Revisor de Qualidade','Revisa cada versão antes da aprovação.','Inspecionar qualidade dos Reels','Revise proporção, assinatura, área segura, gancho, CTA, legenda, ortografia, duplicidade, áudio e prontidão. Classifique e registre observações.',ARRAY['reels','revisao'],ARRAY[]::text[],'{}','{}','Checklist de qualidade e classificação registrados.',2,'google/gemini-3.8-flash','Não aprove conteúdo com problemas críticos.',1,true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.squad_configs (id, name, description, objective, version, is_active, coming_soon, agents, tools, approval_required_for, limits, review_rules, integrations_required, scope_notice, limitations_notice, config) VALUES
('squad-reels-ia','Time de Produção de Reels IA','Linha de produção para transformar ideias, vídeos próprios e referências em Reels originais.','Pesquisar, planejar, escrever, editar, revisar, aprovar e exportar Reels verticais 9:16.',1,true,false,ARRAY['reels-leader','reels-researcher','reels-strategist','reels-scriptwriter','reels-copywriter','reels-template-designer','reels-duality-editor','reels-brand-manager','reels-video-editor','reels-quality-reviewer'],ARRAY[]::text[],ARRAY['exportacao'],'{"maxDurationSeconds":180,"maxProjects":200}',ARRAY['Formato 9:16','Gancho obrigatório','CTA obrigatório','Legenda obrigatória'],ARRAY[]::text[],'Produção integrada no painel ClAuthor.','Referências públicas são usadas apenas como inspiração; publicação no Instagram depende da API oficial da Meta.','{"workspace":"reels","templates":5,"dualityLayouts":3}')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.squad_settings (squad_id, squad_name, is_active, sort_order) VALUES
('squad-reels-ia','Time de Produção de Reels IA',true,11)
ON CONFLICT (squad_id) DO UPDATE SET squad_name = EXCLUDED.squad_name, is_active = true, sort_order = EXCLUDED.sort_order;
