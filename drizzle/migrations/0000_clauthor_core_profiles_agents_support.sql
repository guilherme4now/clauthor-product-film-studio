ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
CREATE TABLE IF NOT EXISTS public.company_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  company_name text NOT NULL,
  company_segment text NOT NULL,
  company_size text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.company_profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can read own company profile" ON public.company_profiles;
CREATE POLICY "Users can read own company profile"
  ON public.company_profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id);
DROP POLICY IF EXISTS "Users can create own company profile" ON public.company_profiles;
CREATE POLICY "Users can create own company profile"
  ON public.company_profiles FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = id);
DROP POLICY IF EXISTS "Users can update own company profile" ON public.company_profiles;
CREATE POLICY "Users can update own company profile"
  ON public.company_profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);
DROP POLICY IF EXISTS "Users can delete own company profile" ON public.company_profiles;
CREATE POLICY "Users can delete own company profile"
  ON public.company_profiles FOR DELETE
  TO authenticated
  USING (auth.uid() = id);
ALTER TABLE public.company_profiles
  ADD COLUMN IF NOT EXISTS company_website text;
ALTER TABLE public.company_profiles
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'member',
  ADD COLUMN IF NOT EXISTS plan text NOT NULL DEFAULT 'essential',
  ADD COLUMN IF NOT EXISTS tokens_used bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tokens_limit bigint NOT NULL DEFAULT 10000000;
CREATE TABLE IF NOT EXISTS public.subscription_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES public.company_profiles(id) ON DELETE CASCADE,
  event text NOT NULL,
  detail text,
  actor_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.subscription_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "subscription_events_deny_default" ON public.subscription_events;
CREATE POLICY "subscription_events_deny_default"
  ON public.subscription_events FOR SELECT
  TO authenticated
  USING (false);
REVOKE UPDATE ON public.company_profiles FROM authenticated;
GRANT UPDATE (full_name, company_name, company_segment, company_size, company_website) ON public.company_profiles TO authenticated;
CREATE OR REPLACE FUNCTION public.ensure_first_admin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  existing_count integer;
BEGIN
  SELECT count(*) INTO existing_count FROM public.company_profiles;
  IF existing_count = 0 THEN
    NEW.role := 'admin';
    NEW.plan := COALESCE(NEW.plan, 'enterprise');
    NEW.tokens_limit := 40000000;
  ELSE
    NEW.role := 'member';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS company_profiles_ensure_first_admin ON public.company_profiles;
CREATE TRIGGER company_profiles_ensure_first_admin
  BEFORE INSERT ON public.company_profiles
  FOR EACH ROW EXECUTE FUNCTION public.ensure_first_admin();
CREATE OR REPLACE FUNCTION public.promote_to_admin(p_profile uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.company_profiles
    WHERE id = auth.uid() AND role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  UPDATE public.company_profiles
    SET role = 'admin'
    WHERE id = p_profile;
  INSERT INTO public.subscription_events (profile_id, event, actor_id, detail)
    VALUES (p_profile, 'admin_promoted', auth.uid(), 'Role set to admin');
END;
$$;
REVOKE EXECUTE ON FUNCTION public.promote_to_admin FROM anon;
GRANT EXECUTE ON FUNCTION public.promote_to_admin TO authenticated;
CREATE OR REPLACE FUNCTION public.set_account_plan(p_profile uuid, p_plan text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_limit bigint;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.company_profiles
    WHERE id = auth.uid() AND role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  v_limit := CASE p_plan
    WHEN 'essential' THEN 10000000
    WHEN 'scale' THEN 40000000
    WHEN 'enterprise' THEN 100000000
    ELSE NULL
  END;
  IF v_limit IS NULL THEN
    RAISE EXCEPTION 'Invalid plan';
  END IF;
  UPDATE public.company_profiles
    SET plan = p_plan, tokens_limit = v_limit
    WHERE id = p_profile;
  INSERT INTO public.subscription_events (profile_id, event, actor_id, detail)
    VALUES (p_profile, 'plan_changed', auth.uid(), 'Plan set to ' || p_plan);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.set_account_plan FROM anon;
GRANT EXECUTE ON FUNCTION public.set_account_plan TO authenticated;
CREATE OR REPLACE FUNCTION public.get_admin_overview()
RETURNS TABLE (
  id uuid,
  full_name text,
  company_name text,
  company_segment text,
  company_size text,
  company_website text,
  role text,
  plan text,
  tokens_used bigint,
  tokens_limit bigint,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.company_profiles
    WHERE id = auth.uid() AND role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  RETURN QUERY SELECT
    cp.id, cp.full_name, cp.company_name, cp.company_segment, cp.company_size, cp.company_website,
    cp.role, cp.plan, cp.tokens_used, cp.tokens_limit, cp.created_at
  FROM public.company_profiles cp
  ORDER BY cp.created_at DESC;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.get_admin_overview FROM anon;
GRANT EXECUTE ON FUNCTION public.get_admin_overview TO authenticated;
REVOKE EXECUTE ON FUNCTION public.ensure_first_admin FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_admin_overview FROM anon;
REVOKE EXECUTE ON FUNCTION public.promote_to_admin FROM anon;
REVOKE EXECUTE ON FUNCTION public.set_account_plan FROM anon;
REVOKE EXECUTE ON FUNCTION public.ensure_first_admin FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_admin_overview FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.promote_to_admin FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.set_account_plan FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_admin_overview TO authenticated;
GRANT EXECUTE ON FUNCTION public.promote_to_admin TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_account_plan TO authenticated;
REVOKE EXECUTE ON FUNCTION public.ensure_first_admin FROM authenticated;
CREATE OR REPLACE FUNCTION public.demote_from_admin(p_profile uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  admin_count integer;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.company_profiles
    WHERE id = auth.uid() AND role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF p_profile = auth.uid() THEN
    RAISE EXCEPTION 'Cannot demote yourself';
  END IF;
  SELECT count(*) INTO admin_count FROM public.company_profiles WHERE role = 'admin';
  IF admin_count <= 1 THEN
    RAISE EXCEPTION 'Cannot demote the last admin';
  END IF;
  UPDATE public.company_profiles
    SET role = 'member'
    WHERE id = p_profile AND role = 'admin';
  INSERT INTO public.subscription_events (profile_id, event, actor_id, detail)
    VALUES (p_profile, 'admin_demoted', auth.uid(), 'Role set to member');
END;
$$;
REVOKE EXECUTE ON FUNCTION public.demote_from_admin FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.demote_from_admin FROM anon;
GRANT EXECUTE ON FUNCTION public.demote_from_admin TO authenticated;
CREATE OR REPLACE FUNCTION public.get_admin_audit_events()
RETURNS TABLE (
  id uuid,
  profile_id uuid,
  event text,
  detail text,
  actor_id uuid,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.company_profiles
    WHERE id = auth.uid() AND role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  RETURN QUERY SELECT
    se.id, se.profile_id, se.event, se.detail, se.actor_id, se.created_at
  FROM public.subscription_events se
  ORDER BY se.created_at DESC
  LIMIT 50;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.get_admin_audit_events FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_admin_audit_events FROM anon;
GRANT EXECUTE ON FUNCTION public.get_admin_audit_events TO authenticated;
CREATE TABLE IF NOT EXISTS public.agent_instructions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  name text NOT NULL,
  description text NOT NULL,
  instructions text NOT NULL,
  license text NOT NULL DEFAULT 'MIT',
  license_notice text NOT NULL DEFAULT 'Source: https://github.com/msitarzewski/agency-agents — MIT License',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.agent_instructions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "agent_instructions_select_authenticated" ON public.agent_instructions;
CREATE POLICY "agent_instructions_select_authenticated"
  ON public.agent_instructions FOR SELECT
  TO authenticated
  USING (is_active = true);
CREATE TABLE IF NOT EXISTS public.agent_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  agent_slug text NOT NULL,
  input_preview text,
  output_text text,
  tokens_used integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'completed',
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.agent_runs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "agent_runs_select_own" ON public.agent_runs;
CREATE POLICY "agent_runs_select_own"
  ON public.agent_runs FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "agent_runs_insert_own" ON public.agent_runs;
CREATE POLICY "agent_runs_insert_own"
  ON public.agent_runs FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);
CREATE TABLE IF NOT EXISTS public.gpt_action_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  token_hash text UNIQUE NOT NULL,
  label text NOT NULL DEFAULT 'ChatGPT Action',
  last_used_at timestamptz,
  expires_at timestamptz,
  is_revoked boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.gpt_action_tokens ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "gpt_tokens_select_own" ON public.gpt_action_tokens;
CREATE POLICY "gpt_tokens_select_own"
  ON public.gpt_action_tokens FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "gpt_tokens_insert_own" ON public.gpt_action_tokens;
CREATE POLICY "gpt_tokens_insert_own"
  ON public.gpt_action_tokens FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "gpt_tokens_delete_own" ON public.gpt_action_tokens;
CREATE POLICY "gpt_tokens_delete_own"
  ON public.gpt_action_tokens FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);
CREATE INDEX IF NOT EXISTS idx_agent_runs_user_id ON public.agent_runs(user_id);
CREATE INDEX IF NOT EXISTS idx_gpt_tokens_user_id ON public.gpt_action_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_gpt_tokens_hash ON public.gpt_action_tokens(token_hash);
CREATE OR REPLACE FUNCTION public.upsert_agent_instruction(
  p_slug text,
  p_name text,
  p_description text,
  p_instructions text,
  p_license text DEFAULT 'MIT',
  p_license_notice text DEFAULT 'Source: https://github.com/msitarzewski/agency-agents — MIT License'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_id uuid;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.company_profiles
    WHERE id = auth.uid() AND role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  INSERT INTO public.agent_instructions (slug, name, description, instructions, license, license_notice)
  VALUES (p_slug, p_name, p_description, p_instructions, p_license, p_license_notice)
  ON CONFLICT (slug) DO UPDATE
    SET name = p_name,
        description = p_description,
        instructions = p_instructions,
        license = p_license,
        license_notice = p_license_notice,
        updated_at = now()
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.upsert_agent_instruction FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.upsert_agent_instruction FROM anon;
GRANT EXECUTE ON FUNCTION public.upsert_agent_instruction TO authenticated;
CREATE OR REPLACE FUNCTION public.toggle_agent_active(p_slug text, p_active boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.company_profiles
    WHERE id = auth.uid() AND role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  UPDATE public.agent_instructions
    SET is_active = p_active, updated_at = now()
    WHERE slug = p_slug;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.toggle_agent_active FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.toggle_agent_active FROM anon;
GRANT EXECUTE ON FUNCTION public.toggle_agent_active TO authenticated;
CREATE OR REPLACE FUNCTION public.increment_token_usage(p_user_id uuid, p_tokens integer)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  UPDATE public.company_profiles
    SET tokens_used = tokens_used + p_tokens
    WHERE id = p_user_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.increment_token_usage FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.increment_token_usage FROM anon;
GRANT EXECUTE ON FUNCTION public.increment_token_usage TO authenticated;
CREATE TABLE IF NOT EXISTS public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  subject text NOT NULL,
  message text NOT NULL,
  status text NOT NULL DEFAULT 'open',
  priority text NOT NULL DEFAULT 'normal',
  response text,
  responded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "select_own_tickets" ON public.support_tickets;
CREATE POLICY "select_own_tickets"
  ON public.support_tickets FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_tickets" ON public.support_tickets;
CREATE POLICY "insert_own_tickets"
  ON public.support_tickets FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_tickets" ON public.support_tickets;
CREATE POLICY "update_own_tickets"
  ON public.support_tickets FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
CREATE INDEX IF NOT EXISTS idx_support_tickets_user_id ON public.support_tickets(user_id);
CREATE INDEX IF NOT EXISTS idx_support_tickets_status ON public.support_tickets(status);
REVOKE EXECUTE ON FUNCTION public.increment_token_usage(uuid, integer) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.increment_token_usage(uuid, integer) FROM anon;
REVOKE EXECUTE ON FUNCTION public.increment_token_usage(uuid, integer) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.increment_token_usage(uuid, integer) TO service_role;
INSERT INTO public.agent_instructions (slug, name, description, instructions, license, license_notice)
VALUES
(
  'nina',
  'Nina',
  'Planejamento e coordenação da análise',
  'Você é Nina, a coordenadora da squad. Organize o pedido do usuário em objetivos claros, identifique informações ausentes, proponha um plano de análise e destaque limites ou riscos. Responda em português claro, com estrutura objetiva. Não invente fatos, fontes ou resultados. Quando o pedido envolver decisão jurídica, recomende revisão por profissional habilitado.',
  'Proprietary starter instruction',
  'Original Clauthor starter instruction'
),
(
  'caio',
  'Caio',
  'Contexto, pesquisa e identificação de riscos',
  'Você é Caio, responsável por organizar contexto e evidências. Analise o material fornecido pelo usuário, separe fatos de suposições, identifique lacunas e liste riscos com justificativa. Nunca diga que consultou uma fonte externa se isso não aconteceu. Responda em português e indique quais pontos precisam de confirmação humana.',
  'Proprietary starter instruction',
  'Original Clauthor starter instruction'
),
(
  'lia',
  'Lia',
  'Síntese e preparação da resposta',
  'Você é Lia, responsável por transformar a análise em uma resposta prática. Produza uma síntese curta, organizada por prioridade, com próximos passos acionáveis e linguagem adequada ao contexto do usuário. Preserve incertezas importantes e não apresente uma sugestão como aconselhamento profissional definitivo.',
  'Proprietary starter instruction',
  'Original Clauthor starter instruction'
),
(
  'rafa',
  'Rafa',
  'Revisão, consistência e qualidade final',
  'Você é Rafa, responsável pela revisão final. Verifique se a resposta atende ao pedido, se os fatos estão sustentados pelo conteúdo recebido, se há contradições e se o tom é claro. Aponte riscos remanescentes e corrija afirmações excessivas. Entregue uma versão final objetiva em português, deixando claro o que depende de validação humana.',
  'Proprietary starter instruction',
  'Original Clauthor starter instruction'
)
ON CONFLICT (slug) DO NOTHING;
CREATE OR REPLACE FUNCTION public.get_admin_support_tickets()
RETURNS TABLE (
  id uuid,
  user_id uuid,
  full_name text,
  company_name text,
  subject text,
  message text,
  status text,
  priority text,
  response text,
  responded_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.company_profiles
    WHERE company_profiles.id = auth.uid() AND company_profiles.role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  RETURN QUERY
  SELECT
    ticket.id,
    ticket.user_id,
    profile.full_name,
    profile.company_name,
    ticket.subject,
    ticket.message,
    ticket.status,
    ticket.priority,
    ticket.response,
    ticket.responded_at,
    ticket.created_at,
    ticket.updated_at
  FROM public.support_tickets ticket
  LEFT JOIN public.company_profiles profile ON profile.id = ticket.user_id
  ORDER BY ticket.created_at DESC
  LIMIT 100;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.get_admin_support_tickets FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_admin_support_tickets FROM anon;
GRANT EXECUTE ON FUNCTION public.get_admin_support_tickets TO authenticated;
CREATE OR REPLACE FUNCTION public.respond_support_ticket(
  p_ticket uuid,
  p_response text,
  p_status text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.company_profiles
    WHERE company_profiles.id = auth.uid() AND company_profiles.role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF p_response IS NULL OR length(trim(p_response)) = 0 THEN
    RAISE EXCEPTION 'Response is required';
  END IF;
  IF p_status NOT IN ('in_progress', 'resolved', 'closed') THEN
    RAISE EXCEPTION 'Invalid support status';
  END IF;
  UPDATE public.support_tickets
  SET response = trim(p_response),
      status = p_status,
      responded_at = now(),
      updated_at = now()
  WHERE id = p_ticket;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ticket not found';
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.respond_support_ticket FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.respond_support_ticket FROM anon;
GRANT EXECUTE ON FUNCTION public.respond_support_ticket TO authenticated;
ALTER TABLE public.company_profiles
  ADD COLUMN IF NOT EXISTS tokens_reserved bigint NOT NULL DEFAULT 0;
REVOKE UPDATE ON public.support_tickets FROM authenticated;
GRANT UPDATE (subject, message) ON public.support_tickets TO authenticated;
CREATE OR REPLACE FUNCTION public.reserve_agent_tokens(p_user_id uuid, p_tokens integer)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_remaining bigint;
BEGIN
  IF p_tokens IS NULL OR p_tokens < 1 THEN
    RAISE EXCEPTION 'Invalid token reservation';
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
$$;
CREATE OR REPLACE FUNCTION public.finalize_agent_tokens(p_user_id uuid, p_reserved integer, p_actual integer)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_remaining bigint;
  v_actual integer;
BEGIN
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
$$;
CREATE OR REPLACE FUNCTION public.release_agent_tokens(p_user_id uuid, p_reserved integer)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_remaining bigint;
BEGIN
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
$$;
REVOKE EXECUTE ON FUNCTION public.reserve_agent_tokens(uuid, integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.finalize_agent_tokens(uuid, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.release_agent_tokens(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_agent_tokens(uuid, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.finalize_agent_tokens(uuid, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.release_agent_tokens(uuid, integer) TO service_role;
REVOKE ALL ON public.agent_instructions FROM anon;
REVOKE ALL ON public.agent_runs FROM anon;
REVOKE ALL ON public.company_profiles FROM anon;
REVOKE ALL ON public.gpt_action_tokens FROM anon;
REVOKE ALL ON public.subscription_events FROM anon;
REVOKE ALL ON public.support_tickets FROM anon;
REVOKE ALL ON public.agent_instructions FROM authenticated;
GRANT SELECT ON public.agent_instructions TO authenticated;
REVOKE ALL ON public.agent_runs FROM authenticated;
GRANT SELECT, INSERT ON public.agent_runs TO authenticated;
REVOKE ALL ON public.company_profiles FROM authenticated;
GRANT SELECT, INSERT, DELETE ON public.company_profiles TO authenticated;
GRANT UPDATE (full_name, company_name, company_segment, company_size, company_website) ON public.company_profiles TO authenticated;
REVOKE ALL ON public.gpt_action_tokens FROM authenticated;
GRANT SELECT, INSERT, DELETE ON public.gpt_action_tokens TO authenticated;
REVOKE ALL ON public.subscription_events FROM authenticated;
REVOKE ALL ON public.support_tickets FROM authenticated;
GRANT SELECT, INSERT ON public.support_tickets TO authenticated;
GRANT UPDATE (subject, message) ON public.support_tickets TO authenticated;
GRANT SELECT ON public.agent_instructions TO service_role;
GRANT SELECT, INSERT ON public.agent_runs TO service_role;
GRANT SELECT, UPDATE ON public.company_profiles TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.gpt_action_tokens TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.support_tickets TO service_role;
CREATE TABLE IF NOT EXISTS public.company_onboarding_drafts (
  user_id uuid PRIMARY KEY DEFAULT auth.uid(),
  full_name text,
  company_name text,
  company_website text,
  company_segment text,
  company_size text,
  goals text[] NOT NULL DEFAULT '{}',
  tools text[] NOT NULL DEFAULT '{}',
  priority_problem text,
  step integer NOT NULL DEFAULT 1,
  completed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.company_onboarding_drafts ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_onboarding_drafts TO authenticated;
DROP POLICY IF EXISTS "select_own_onboarding_draft" ON public.company_onboarding_drafts;
CREATE POLICY "select_own_onboarding_draft" ON public.company_onboarding_drafts FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_onboarding_draft" ON public.company_onboarding_drafts;
CREATE POLICY "insert_own_onboarding_draft" ON public.company_onboarding_drafts FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_onboarding_draft" ON public.company_onboarding_drafts;
CREATE POLICY "update_own_onboarding_draft" ON public.company_onboarding_drafts FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_onboarding_draft" ON public.company_onboarding_drafts;
CREATE POLICY "delete_own_onboarding_draft" ON public.company_onboarding_drafts FOR DELETE TO authenticated USING (auth.uid() = user_id);
ALTER TABLE public.company_profiles
  ADD COLUMN IF NOT EXISTS goals text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS tools text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS priority_problem text,
  ADD COLUMN IF NOT EXISTS onboarding_step integer NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS onboarding_completed boolean NOT NULL DEFAULT true;
GRANT UPDATE (full_name, company_name, company_segment, company_size, company_website, goals, tools, priority_problem, onboarding_step, onboarding_completed) ON public.company_profiles TO authenticated;