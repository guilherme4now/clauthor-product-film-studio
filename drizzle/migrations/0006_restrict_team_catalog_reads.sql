DROP POLICY IF EXISTS select_squad_settings ON public.squad_settings;
CREATE POLICY select_squad_settings ON public.squad_settings
  FOR SELECT TO authenticated
  USING (is_active = true OR public.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS select_squad_configs ON public.squad_configs;
CREATE POLICY select_squad_configs ON public.squad_configs
  FOR SELECT TO authenticated
  USING (is_active = true OR public.has_role(auth.uid(), 'admin'::public.app_role));