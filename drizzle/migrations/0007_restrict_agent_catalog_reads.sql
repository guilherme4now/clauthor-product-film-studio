DROP POLICY IF EXISTS select_agent_catalog ON public.agent_catalog;
CREATE POLICY select_agent_catalog ON public.agent_catalog
  FOR SELECT TO authenticated
  USING (is_active = true OR public.has_role(auth.uid(), 'admin'::public.app_role));