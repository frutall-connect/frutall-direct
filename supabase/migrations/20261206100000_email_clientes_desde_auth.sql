BEGIN;

-- El CRM solo recibe el correo de esta RPC, disponible para admin/superadmin.
-- El email vive en auth.users; perfiles contiene los datos comerciales.
CREATE OR REPLACE FUNCTION public.frutall_clientes_comerciales()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $fn$
BEGIN
  IF public.frutall_rol_comercial() NOT IN ('admin','superadmin') THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Rol no autorizado';
  END IF;

  RETURN COALESCE((
    SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id',p.id,
      'empresa',p.empresa,
      'contacto',p.contacto,
      'telefono',p.telefono,
      'direccion',p.direccion,
      'cif',p.cif,
      'email',u.email,
      'autorizado',COALESCE(c.autorizado,false),
      'tarjeta',COALESCE(c.tarjeta,false),
      'contra_entrega',COALESCE(c.contra_entrega,false),
      'aplazado',COALESCE(c.aplazado,false),
      'predeterminado',c.predeterminado
    ) ORDER BY p.id)
    FROM public.perfiles AS p
    LEFT JOIN auth.users AS u ON u.id=p.id
    LEFT JOIN public.frutall_condiciones_comerciales AS c ON c.cliente_id=p.id
    WHERE p.rol::text='cliente'
  ),'[]'::jsonb);
END;
$fn$;

REVOKE ALL ON FUNCTION public.frutall_clientes_comerciales()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.frutall_clientes_comerciales()
  TO authenticated;

COMMIT;
