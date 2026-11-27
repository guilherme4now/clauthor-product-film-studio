-- Extended Account Center tables for Clauthor SaaS
-- All tables enforce strict per-user Row Level Security (auth.uid() = user_id)

CREATE TABLE IF NOT EXISTS public.user_account_details (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  avatar_url TEXT,
  display_name TEXT,
  phone TEXT,
  tax_id TEXT,
  birth_date TEXT,
  address_line TEXT,
  city TEXT,
  state TEXT,
  postal_code TEXT,
  country TEXT DEFAULT 'Brasil',
  language TEXT DEFAULT 'pt-BR',
  timezone TEXT DEFAULT 'America/Sao_Paulo',
  billing_name TEXT,
  billing_tax_id TEXT,
  billing_address TEXT,
  referral_code TEXT UNIQUE,
  preferences JSONB NOT NULL DEFAULT '{
    "email_notifications": true,
    "in_app_notifications": true,
    "billing_alerts": true,
    "renewal_notices": true,
    "payment_failed_alerts": true,
    "product_updates": true,
    "marketing_emails": false,
    "cookie_analytics": true
  }'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.user_account_details ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'user_account_details' AND policyname = 'Users read own account details'
  ) THEN
    CREATE POLICY "Users read own account details"
      ON public.user_account_details FOR SELECT
      USING (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'user_account_details' AND policyname = 'Users upsert own account details'
  ) THEN
    CREATE POLICY "Users upsert own account details"
      ON public.user_account_details FOR INSERT
      WITH CHECK (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'user_account_details' AND policyname = 'Users update own account details'
  ) THEN
    CREATE POLICY "Users update own account details"
      ON public.user_account_details FOR UPDATE
      USING (auth.uid() = user_id)
      WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;
