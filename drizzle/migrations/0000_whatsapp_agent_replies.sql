ALTER TABLE public.whatsapp_connections
  ADD COLUMN IF NOT EXISTS reply_mode text NOT NULL DEFAULT 'self',
  ADD COLUMN IF NOT EXISTS allowed_numbers text[] NOT NULL DEFAULT '{}';

ALTER TABLE public.whatsapp_connections
  ADD CONSTRAINT whatsapp_connections_reply_mode_check CHECK (reply_mode IN ('self','allowlist','everyone'));

CREATE TABLE public.whatsapp_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  instance_name text NOT NULL,
  remote_jid text NOT NULL,
  message_id text NOT NULL,
  direction text NOT NULL CHECK (direction IN ('in','out')),
  from_me boolean NOT NULL DEFAULT false,
  message_type text,
  body text,
  agent_name text,
  payload jsonb,
  status text NOT NULL DEFAULT 'received' CHECK (status IN ('received','processing','replied','ignored','failed','sent')),
  error text,
  reply_to text,
  tokens_used integer NOT NULL DEFAULT 0,
  attempts integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  UNIQUE (instance_name, message_id)
);

GRANT SELECT ON public.whatsapp_messages TO authenticated;
GRANT ALL ON public.whatsapp_messages TO service_role;

ALTER TABLE public.whatsapp_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY whatsapp_messages_select_own ON public.whatsapp_messages
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE INDEX whatsapp_messages_chat_idx ON public.whatsapp_messages (user_id, remote_jid, created_at DESC);