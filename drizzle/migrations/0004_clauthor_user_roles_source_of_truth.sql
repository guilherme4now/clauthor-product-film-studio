CREATE TYPE public.app_role AS ENUM ('admin', 'member');
CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read_own_roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

-- Profile role column is a mirror of user_roles; it cannot be set directly.
CREATE OR REPLACE FUNCTION public.ensure_first_admin()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  NEW.role := CASE WHEN public.has_role(NEW.id, 'admin') THEN 'admin' ELSE 'member' END;
  IF TG_OP = 'INSERT' THEN
    NEW.plan := COALESCE(NEW.plan, 'essential');
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS company_profiles_ensure_first_admin ON public.company_profiles;
CREATE TRIGGER company_profiles_ensure_first_admin
  BEFORE INSERT OR UPDATE OF role ON public.company_profiles
  FOR EACH ROW EXECUTE FUNCTION public.ensure_first_admin();

CREATE OR REPLACE FUNCTION public.sync_profile_role()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_user uuid := COALESCE(NEW.user_id, OLD.user_id);
BEGIN
  UPDATE public.company_profiles SET role = role WHERE id = v_user;
  RETURN NULL;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.sync_profile_role() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER user_roles_sync_profile
  AFTER INSERT OR UPDATE OR DELETE ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION public.sync_profile_role();

CREATE OR REPLACE FUNCTION public.promote_to_admin(p_profile uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  INSERT INTO public.user_roles (user_id, role) VALUES (p_profile, 'admin') ON CONFLICT DO NOTHING;
  INSERT INTO public.subscription_events (profile_id, event, actor_id, detail)
    VALUES (p_profile, 'admin_promoted', auth.uid(), 'Role set to admin');
END;
$$;
REVOKE EXECUTE ON FUNCTION public.promote_to_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.promote_to_admin(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.demote_from_admin(p_profile uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE admin_count integer;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF p_profile = auth.uid() THEN
    RAISE EXCEPTION 'Cannot demote yourself';
  END IF;
  SELECT count(*) INTO admin_count FROM public.user_roles WHERE role = 'admin';
  IF admin_count <= 1 THEN
    RAISE EXCEPTION 'Cannot demote the last admin';
  END IF;
  DELETE FROM public.user_roles WHERE user_id = p_profile AND role = 'admin';
  INSERT INTO public.subscription_events (profile_id, event, actor_id, detail)
    VALUES (p_profile, 'admin_demoted', auth.uid(), 'Role set to member');
END;
$$;
REVOKE EXECUTE ON FUNCTION public.demote_from_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.demote_from_admin(uuid) TO authenticated;

REVOKE ALL ON public.whatsapp_connections FROM anon;