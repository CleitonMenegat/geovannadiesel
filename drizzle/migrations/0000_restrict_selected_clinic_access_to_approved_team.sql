CREATE OR REPLACE FUNCTION public.is_approved_clinic_member(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT _user_id = auth.uid() AND EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN public.user_roles r ON r.user_id = p.id
    WHERE p.id = _user_id
      AND p.approved = true
      AND r.role IN ('admin'::public.app_role, 'receptionist'::public.app_role)
  );
$$;
REVOKE ALL ON FUNCTION public.is_approved_clinic_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_approved_clinic_member(uuid) TO authenticated, service_role;

ALTER POLICY appointments_auth_all ON public.appointments
USING (public.is_approved_clinic_member((SELECT auth.uid())))
WITH CHECK (public.is_approved_clinic_member((SELECT auth.uid())));
ALTER POLICY service_types_auth_all ON public.service_types
USING (public.is_approved_clinic_member((SELECT auth.uid())))
WITH CHECK (public.is_approved_clinic_member((SELECT auth.uid())));
ALTER POLICY whatsapp_sending_logs_auth_all ON public.whatsapp_sending_logs
USING (public.is_approved_clinic_member((SELECT auth.uid())))
WITH CHECK (public.is_approved_clinic_member((SELECT auth.uid())));
ALTER POLICY whatsapp_sending_profiles_auth_all ON public.whatsapp_sending_profiles
USING (public.is_approved_clinic_member((SELECT auth.uid())))
WITH CHECK (public.is_approved_clinic_member((SELECT auth.uid())));
ALTER POLICY convenios_auth_all ON public.convenios
USING (public.is_approved_clinic_member((SELECT auth.uid())))
WITH CHECK (public.is_approved_clinic_member((SELECT auth.uid())));
ALTER POLICY templates_auth_all ON public.whatsapp_templates
USING (public.is_approved_clinic_member((SELECT auth.uid())))
WITH CHECK (public.is_approved_clinic_member((SELECT auth.uid())));
ALTER POLICY patients_auth_all ON public.patients
USING (public.is_approved_clinic_member((SELECT auth.uid())))
WITH CHECK (public.is_approved_clinic_member((SELECT auth.uid())));

ALTER POLICY profiles_insert_own ON public.profiles
WITH CHECK (auth.uid() = id AND approved = false);

ALTER POLICY clinica_authenticated_read ON storage.objects
USING (bucket_id = 'clinica' AND public.is_approved_clinic_member((SELECT auth.uid())));