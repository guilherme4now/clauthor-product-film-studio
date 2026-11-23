DROP POLICY IF EXISTS "read_credit_pricing" ON public.credit_pricing;
REVOKE SELECT ON public.credit_pricing FROM anon;
CREATE POLICY "read_credit_pricing" ON public.credit_pricing
  FOR SELECT TO authenticated
  USING (auth.uid() IS NOT NULL);