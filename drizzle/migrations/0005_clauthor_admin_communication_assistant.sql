CREATE TABLE public.message_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  type text NOT NULL DEFAULT 'custom',
  subject text NOT NULL DEFAULT '',
  body text NOT NULL DEFAULT '',
  variables text[] NOT NULL DEFAULT '{}',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  template_id uuid REFERENCES public.message_templates(id) ON DELETE SET NULL,
  custom_subject text,
  custom_body text,
  type text NOT NULL DEFAULT 'custom',
  segment_filter jsonb,
  trigger_type text,
  trigger_value text,
  status text NOT NULL DEFAULT 'draft',
  scheduled_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  total_sent integer NOT NULL DEFAULT 0,
  total_delivered integer NOT NULL DEFAULT 0,
  total_failed integer NOT NULL DEFAULT 0,
  total_opened integer NOT NULL DEFAULT 0,
  total_responded integer NOT NULL DEFAULT 0,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.automations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  trigger_type text NOT NULL DEFAULT 'manual',
  trigger_config jsonb,
  conditions jsonb,
  action_type text NOT NULL DEFAULT 'send_message',
  action_config jsonb,
  is_active boolean NOT NULL DEFAULT false,
  requires_approval boolean NOT NULL DEFAULT true,
  max_frequency_hours integer NOT NULL DEFAULT 24,
  total_executions integer NOT NULL DEFAULT 0,
  total_successes integer NOT NULL DEFAULT 0,
  total_failures integer NOT NULL DEFAULT 0,
  last_executed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.admin_chat_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid NOT NULL,
  title text NOT NULL DEFAULT 'Nova conversa',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.admin_chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.admin_chat_sessions(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL,
  metadata jsonb,
  tokens_used integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX admin_chat_messages_session_idx ON public.admin_chat_messages(session_id, created_at);
CREATE INDEX admin_chat_sessions_admin_idx ON public.admin_chat_sessions(admin_id, updated_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.message_templates, public.campaigns, public.automations, public.admin_chat_sessions, public.admin_chat_messages TO authenticated;
GRANT ALL ON public.message_templates, public.campaigns, public.automations, public.admin_chat_sessions, public.admin_chat_messages TO service_role;

ALTER TABLE public.message_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_chat_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_chat_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admins_manage_templates" ON public.message_templates FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "admins_manage_campaigns" ON public.campaigns FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "admins_manage_automations" ON public.automations FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "admins_own_chat_sessions" ON public.admin_chat_sessions FOR ALL TO authenticated
  USING (admin_id = auth.uid() AND public.has_role(auth.uid(), 'admin'))
  WITH CHECK (admin_id = auth.uid() AND public.has_role(auth.uid(), 'admin'));
CREATE POLICY "admins_own_chat_messages" ON public.admin_chat_messages FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin') AND EXISTS (SELECT 1 FROM public.admin_chat_sessions s WHERE s.id = session_id AND s.admin_id = auth.uid()))
  WITH CHECK (public.has_role(auth.uid(), 'admin') AND EXISTS (SELECT 1 FROM public.admin_chat_sessions s WHERE s.id = session_id AND s.admin_id = auth.uid()));

CREATE TRIGGER message_templates_updated_at BEFORE UPDATE ON public.message_templates FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER campaigns_updated_at BEFORE UPDATE ON public.campaigns FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER automations_updated_at BEFORE UPDATE ON public.automations FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER admin_chat_sessions_updated_at BEFORE UPDATE ON public.admin_chat_sessions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();