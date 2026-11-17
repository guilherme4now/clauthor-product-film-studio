REVOKE INSERT ON company_profiles FROM authenticated;
GRANT INSERT (
  id,
  full_name,
  company_name,
  company_segment,
  company_size,
  company_website,
  goals,
  tools,
  priority_problem,
  onboarding_step,
  onboarding_completed
) ON company_profiles TO authenticated;
REVOKE ALL ON company_onboarding_drafts FROM anon;
REVOKE ALL ON company_onboarding_drafts FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON company_onboarding_drafts TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON company_onboarding_drafts TO service_role;
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION set_updated_at() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION set_updated_at() TO authenticated;
DROP TRIGGER IF EXISTS company_onboarding_drafts_updated_at ON company_onboarding_drafts;
CREATE TRIGGER company_onboarding_drafts_updated_at
  BEFORE UPDATE ON company_onboarding_drafts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TABLE IF NOT EXISTS squad_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  request_text text NOT NULL,
  final_output text,
  total_tokens integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'running',
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);
ALTER TABLE squad_runs ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON squad_runs TO authenticated;
GRANT SELECT, INSERT, UPDATE ON squad_runs TO service_role;
DROP POLICY IF EXISTS "select_own_squad_runs" ON squad_runs;
CREATE POLICY "select_own_squad_runs" ON squad_runs FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_squad_runs" ON squad_runs;
CREATE POLICY "insert_own_squad_runs" ON squad_runs
  TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_squad_runs" ON squad_runs;
CREATE POLICY "update_own_squad_runs" ON squad_runs
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TABLE IF NOT EXISTS squad_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  squad_run_id uuid NOT NULL REFERENCES squad_runs(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  step_index integer NOT NULL,
  agent_slug text NOT NULL,
  agent_name text NOT NULL,
  input_summary text,
  output_text text,
  tokens_used integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE squad_steps ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON squad_steps TO authenticated;
GRANT SELECT, INSERT, UPDATE ON squad_steps TO service_role;
DROP POLICY IF EXISTS "select_own_squad_steps" ON squad_steps;
CREATE POLICY "select_own_squad_steps" ON squad_steps FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_squad_steps" ON squad_steps;
CREATE POLICY "insert_own_squad_steps" ON squad_steps
  TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_squad_steps" ON squad_steps;
CREATE POLICY "update_own_squad_steps" ON squad_steps
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE INDEX IF NOT EXISTS idx_squad_steps_run_id ON squad_steps(squad_run_id);
CREATE INDEX IF NOT EXISTS idx_squad_runs_user_id ON squad_runs(user_id);
CREATE TABLE IF NOT EXISTS squad_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  squad_id text UNIQUE NOT NULL,
  squad_name text NOT NULL,
  is_active boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
ALTER TABLE squad_settings ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON squad_settings TO authenticated;
DROP POLICY IF EXISTS "select_squad_settings" ON squad_settings;
CREATE POLICY "select_squad_settings"
  ON squad_settings FOR SELECT
  TO authenticated USING (true);
CREATE OR REPLACE FUNCTION public.toggle_squad_active(p_squad_id text, p_active boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.company_profiles
    WHERE id = auth.uid() AND role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  UPDATE public.squad_settings
  SET is_active = p_active, updated_at = now()
  WHERE squad_id = p_squad_id;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.toggle_squad_active(text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.toggle_squad_active(text, boolean) TO authenticated;
INSERT INTO squad_settings (squad_id, squad_name, is_active, sort_order) VALUES
  ('squad-videos', 'Squad de Vídeos', true, 1),
  ('squad-conteudo', 'Squad de Conteúdo', true, 2),
  ('squad-marketing', 'Squad de Marketing', true, 3),
  ('squad-juridico', 'Squad Jurídico', true, 4),
  ('squad-reputacao', 'Squad Reputação', false, 5),
  ('squad-social-seller', 'Squad Social Seller', false, 6),
  ('squad-reacende', 'Squad Reacende', true, 7),
  ('squad-videos-virais', 'Squad de Vídeos Virais', false, 8)
ON CONFLICT (squad_id) DO NOTHING;
DROP POLICY IF EXISTS "users_upload_own_attachments" ON storage.objects;
CREATE POLICY "users_upload_own_attachments"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'squad-attachments' AND (storage.foldername(name))[1] = auth.uid()::text);
DROP POLICY IF EXISTS "users_read_own_attachments" ON storage.objects;
CREATE POLICY "users_read_own_attachments"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'squad-attachments' AND (storage.foldername(name))[1] = auth.uid()::text);
DROP POLICY IF EXISTS "users_delete_own_attachments" ON storage.objects;
CREATE POLICY "users_delete_own_attachments"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'squad-attachments' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE TABLE IF NOT EXISTS user_integrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  provider text NOT NULL,
  category text NOT NULL DEFAULT 'messaging',
  status text NOT NULL DEFAULT 'disconnected',
  display_name text,
  metadata jsonb DEFAULT '{}'::jsonb,
  connected_at timestamptz,
  last_sync_at timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(user_id, provider)
);
ALTER TABLE user_integrations ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON user_integrations TO authenticated;
DROP POLICY IF EXISTS "select_own_integrations" ON user_integrations;
CREATE POLICY "select_own_integrations" ON user_integrations
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_integrations" ON user_integrations;
CREATE POLICY "insert_own_integrations" ON user_integrations
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_integrations" ON user_integrations;
CREATE POLICY "update_own_integrations" ON user_integrations
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_integrations" ON user_integrations;
CREATE POLICY "delete_own_integrations" ON user_integrations
  FOR DELETE TO authenticated USING (auth.uid() = user_id);
CREATE INDEX IF NOT EXISTS idx_user_integrations_user_id ON user_integrations(user_id);
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'company_profiles' AND column_name = 'payment_provider') THEN
    ALTER TABLE company_profiles ADD COLUMN payment_provider text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'company_profiles' AND column_name = 'payment_customer_id') THEN
    ALTER TABLE company_profiles ADD COLUMN payment_customer_id text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'company_profiles' AND column_name = 'subscription_status') THEN
    ALTER TABLE company_profiles ADD COLUMN subscription_status text NOT NULL DEFAULT 'none';
  END IF;
END $$;
DO $$
DECLARE
  fn_record record;
BEGIN
  FOR fn_record IN
    SELECT p.oid, p.proname, pg_get_function_identity_arguments(p.oid) as args
    FROM pg_proc p
    JOIN pg_namespace n ON p.pronamespace = n.oid
    WHERE n.nspname = 'public'
      AND p.prosecdef = true
      AND p.proname IN (
        'demote_from_admin', 'get_admin_audit_events', 'get_admin_overview',
        'get_admin_support_tickets', 'promote_to_admin', 'respond_support_ticket',
        'set_account_plan', 'toggle_agent_active', 'toggle_squad_active',
        'upsert_agent_instruction', 'finalize_agent_tokens', 'reserve_agent_tokens',
        'release_agent_tokens', 'increment_token_usage', 'ensure_first_admin'
      )
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION public.%I(%s) FROM PUBLIC', fn_record.proname, fn_record.args);
    EXECUTE format('REVOKE EXECUTE ON FUNCTION public.%I(%s) FROM anon', fn_record.proname, fn_record.args);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%I(%s) TO authenticated', fn_record.proname, fn_record.args);
  END LOOP;
END $$;
CREATE OR REPLACE FUNCTION public.set_payment_provider(
  p_profile uuid,
  p_provider text,
  p_customer_id text DEFAULT NULL,
  p_subscription_status text DEFAULT 'active'
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM company_profiles WHERE id = p_profile) THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM company_profiles WHERE id = auth.uid() AND role = 'admin') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  UPDATE company_profiles
  SET payment_provider = p_provider,
      payment_customer_id = p_customer_id,
      subscription_status = p_subscription_status,
      updated_at = now()
  WHERE id = p_profile;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.set_payment_provider(uuid, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_payment_provider(uuid, text, text, text) TO authenticated;
DROP FUNCTION IF EXISTS public.get_admin_overview();
CREATE FUNCTION public.get_admin_overview()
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
  created_at timestamptz,
  payment_provider text,
  payment_customer_id text,
  subscription_status text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM company_profiles cp_inner WHERE cp_inner.id = auth.uid() AND cp_inner.role = 'admin') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  RETURN QUERY SELECT
    cp.id AS id,
    cp.full_name AS full_name,
    cp.company_name AS company_name,
    cp.company_segment AS company_segment,
    cp.company_size AS company_size,
    cp.company_website AS company_website,
    cp.role AS role,
    cp.plan AS plan,
    cp.tokens_used AS tokens_used,
    cp.tokens_limit AS tokens_limit,
    cp.created_at AS created_at,
    cp.payment_provider AS payment_provider,
    cp.payment_customer_id AS payment_customer_id,
    cp.subscription_status AS subscription_status
  FROM company_profiles cp
  ORDER BY cp.created_at DESC;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.get_admin_overview() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_overview() TO authenticated;
CREATE TABLE IF NOT EXISTS user_squad_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  squad_id text NOT NULL,
  squad_name text NOT NULL,
  status text NOT NULL DEFAULT 'active',
  plan text NOT NULL DEFAULT 'essential',
  price_cents integer NOT NULL DEFAULT 0,
  current_period_start timestamptz DEFAULT now(),
  current_period_end timestamptz,
  canceled_at timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
ALTER TABLE user_squad_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_squad_subscriptions_unique
  ON user_squad_subscriptions (user_id, squad_id);
CREATE INDEX IF NOT EXISTS idx_user_squad_subscriptions_user_id
  ON user_squad_subscriptions (user_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON user_squad_subscriptions TO authenticated;
GRANT SELECT ON user_squad_subscriptions TO service_role;
DROP POLICY IF EXISTS "select_own_subscriptions" ON user_squad_subscriptions;
CREATE POLICY "select_own_subscriptions"
  ON user_squad_subscriptions FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_subscriptions" ON user_squad_subscriptions;
CREATE POLICY "insert_own_subscriptions"
  ON user_squad_subscriptions FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_subscriptions" ON user_squad_subscriptions;
CREATE POLICY "update_own_subscriptions"
  ON user_squad_subscriptions FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_subscriptions" ON user_squad_subscriptions;
CREATE POLICY "delete_own_subscriptions"
  ON user_squad_subscriptions FOR DELETE
  TO authenticated USING (auth.uid() = user_id);
DO $$ BEGIN
  ALTER TABLE public.squad_runs ADD COLUMN IF NOT EXISTS squad_config_id text;
  ALTER TABLE public.squad_runs ADD COLUMN IF NOT EXISTS plan jsonb;
  ALTER TABLE public.squad_runs ADD COLUMN IF NOT EXISTS cost_estimate numeric(10,4) DEFAULT 0;
  ALTER TABLE public.squad_runs ADD COLUMN IF NOT EXISTS error_message text;
  ALTER TABLE public.squad_runs ADD COLUMN IF NOT EXISTS cancelled_at timestamptz;
  ALTER TABLE public.squad_runs ADD COLUMN IF NOT EXISTS current_step text;
END $$;
DO $$ BEGIN
  ALTER TABLE public.squad_steps ADD COLUMN IF NOT EXISTS task_id uuid;
  ALTER TABLE public.squad_steps ADD COLUMN IF NOT EXISTS agent_id text;
  ALTER TABLE public.squad_steps ADD COLUMN IF NOT EXISTS tool_name text;
  ALTER TABLE public.squad_steps ADD COLUMN IF NOT EXISTS attempts integer DEFAULT 0;
  ALTER TABLE public.squad_steps ADD COLUMN IF NOT EXISTS completed_at timestamptz;
END $$;
CREATE TABLE IF NOT EXISTS public.squad_configs (
  id text PRIMARY KEY,
  name text NOT NULL,
  description text NOT NULL,
  objective text NOT NULL,
  version integer NOT NULL DEFAULT 1,
  is_active boolean NOT NULL DEFAULT true,
  coming_soon boolean NOT NULL DEFAULT false,
  agents text[] NOT NULL DEFAULT '{}',
  tools text[] NOT NULL DEFAULT '{}',
  approval_required_for text[] NOT NULL DEFAULT '{}',
  limits jsonb NOT NULL DEFAULT '{"max_steps":10,"max_retries_per_task":2,"max_execution_minutes":10,"max_cost":1.00}'::jsonb,
  review_rules text[] NOT NULL DEFAULT '{}',
  integrations_required text[] NOT NULL DEFAULT '{}',
  scope_notice text NOT NULL DEFAULT '',
  limitations_notice text NOT NULL DEFAULT '',
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.squad_configs ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.squad_configs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.squad_configs TO service_role;
DROP POLICY IF EXISTS "select_squad_configs" ON public.squad_configs;
CREATE POLICY "select_squad_configs"
  ON public.squad_configs FOR SELECT
  TO authenticated USING (true);
CREATE TABLE IF NOT EXISTS public.agent_catalog (
  id text PRIMARY KEY,
  name text NOT NULL,
  description text NOT NULL,
  function text NOT NULL,
  instructions text NOT NULL,
  task_types text[] NOT NULL DEFAULT '{}',
  tools_allowed text[] NOT NULL DEFAULT '{}',
  input_schema jsonb NOT NULL DEFAULT '{}'::jsonb,
  output_schema jsonb NOT NULL DEFAULT '{}'::jsonb,
  completion_criteria text NOT NULL DEFAULT '',
  max_retries integer NOT NULL DEFAULT 2,
  model text NOT NULL DEFAULT 'gpt-4o-mini',
  safety_rules text NOT NULL DEFAULT '',
  prompt_version integer NOT NULL DEFAULT 1,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.agent_catalog ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.agent_catalog TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.agent_catalog TO service_role;
DROP POLICY IF EXISTS "select_agent_catalog" ON public.agent_catalog;
CREATE POLICY "select_agent_catalog"
  ON public.agent_catalog FOR SELECT
  TO authenticated USING (true);
CREATE TABLE IF NOT EXISTS public.squad_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  execution_id uuid NOT NULL REFERENCES public.squad_runs(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  agent_id text NOT NULL,
  agent_name text NOT NULL,
  task_type text NOT NULL,
  description text NOT NULL,
  input_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  output_data text,
  dependencies uuid[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'pending',
  attempts integer NOT NULL DEFAULT 0,
  error text,
  tokens_used integer NOT NULL DEFAULT 0,
  step_order integer NOT NULL DEFAULT 0,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_squad_tasks_execution ON public.squad_tasks(execution_id);
CREATE INDEX IF NOT EXISTS idx_squad_tasks_user ON public.squad_tasks(user_id);
ALTER TABLE public.squad_tasks ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.squad_tasks TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.squad_tasks TO service_role;
DROP POLICY IF EXISTS "select_own_tasks" ON public.squad_tasks;
CREATE POLICY "select_own_tasks"
  ON public.squad_tasks FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_tasks" ON public.squad_tasks;
CREATE POLICY "insert_own_tasks"
  ON public.squad_tasks FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_tasks" ON public.squad_tasks;
CREATE POLICY "update_own_tasks"
  ON public.squad_tasks FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_tasks" ON public.squad_tasks;
CREATE POLICY "delete_own_tasks"
  ON public.squad_tasks FOR DELETE
  TO authenticated USING (auth.uid() = user_id);
CREATE TABLE IF NOT EXISTS public.tool_calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  execution_id uuid NOT NULL REFERENCES public.squad_runs(id) ON DELETE CASCADE,
  task_id uuid REFERENCES public.squad_tasks(id) ON DELETE SET NULL,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  tool_name text NOT NULL,
  input_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  output_data jsonb,
  status text NOT NULL DEFAULT 'pending',
  error text,
  approval_required boolean NOT NULL DEFAULT false,
  approved_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);
CREATE INDEX IF NOT EXISTS idx_tool_calls_execution ON public.tool_calls(execution_id);
CREATE INDEX IF NOT EXISTS idx_tool_calls_user ON public.tool_calls(user_id);
ALTER TABLE public.tool_calls ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.tool_calls TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tool_calls TO service_role;
DROP POLICY IF EXISTS "select_own_tool_calls" ON public.tool_calls;
CREATE POLICY "select_own_tool_calls"
  ON public.tool_calls FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_tool_calls" ON public.tool_calls;
CREATE POLICY "insert_own_tool_calls"
  ON public.tool_calls FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_tool_calls" ON public.tool_calls;
CREATE POLICY "update_own_tool_calls"
  ON public.tool_calls FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TABLE IF NOT EXISTS public.approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  execution_id uuid NOT NULL REFERENCES public.squad_runs(id) ON DELETE CASCADE,
  task_id uuid REFERENCES public.squad_tasks(id) ON DELETE SET NULL,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  action_type text NOT NULL,
  preview text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  approved_by uuid,
  comment text,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
CREATE INDEX IF NOT EXISTS idx_approvals_execution ON public.approvals(execution_id);
CREATE INDEX IF NOT EXISTS idx_approvals_user ON public.approvals(user_id);
ALTER TABLE public.approvals ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.approvals TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.approvals TO service_role;
DROP POLICY IF EXISTS "select_own_approvals" ON public.approvals;
CREATE POLICY "select_own_approvals"
  ON public.approvals FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_approvals" ON public.approvals;
CREATE POLICY "insert_own_approvals"
  ON public.approvals FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_approvals" ON public.approvals;
CREATE POLICY "update_own_approvals"
  ON public.approvals FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  execution_id uuid REFERENCES public.squad_runs(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_execution ON public.audit_logs(execution_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user ON public.audit_logs(user_id);
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON public.audit_logs TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.audit_logs TO service_role;
DROP POLICY IF EXISTS "select_own_audit_logs" ON public.audit_logs;
CREATE POLICY "select_own_audit_logs"
  ON public.audit_logs FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_audit_logs" ON public.audit_logs;
CREATE POLICY "insert_own_audit_logs"
  ON public.audit_logs FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE TABLE IF NOT EXISTS public.api_keys_config (
  id text PRIMARY KEY,
  display_name text NOT NULL,
  description text NOT NULL,
  provider text NOT NULL,
  is_configured boolean NOT NULL DEFAULT false,
  configured_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.api_keys_config ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.api_keys_config TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.api_keys_config TO service_role;
DROP POLICY IF EXISTS "select_api_keys_admin" ON public.api_keys_config;
CREATE POLICY "select_api_keys_admin"
  ON public.api_keys_config FOR SELECT
  TO authenticated USING (
    EXISTS (SELECT 1 FROM public.company_profiles WHERE id = auth.uid() AND role = 'admin')
  );
CREATE OR REPLACE FUNCTION public.set_api_key_configured(
  p_id text,
  p_is_configured boolean
)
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
  INSERT INTO public.api_keys_config (id, display_name, description, provider, is_configured, configured_by)
  VALUES (p_id, p_id, p_id, p_id, p_is_configured, auth.uid())
  ON CONFLICT (id) DO UPDATE
  SET is_configured = p_is_configured, configured_by = auth.uid(), updated_at = now();
END;
$$;
REVOKE EXECUTE ON FUNCTION public.set_api_key_configured(text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_api_key_configured(text, boolean) TO authenticated;