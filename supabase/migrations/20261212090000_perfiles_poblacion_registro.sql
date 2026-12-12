BEGIN;

ALTER TABLE public.perfiles
  ADD COLUMN IF NOT EXISTS poblacion text NOT NULL DEFAULT '';

DO $check_schema$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'perfiles'
      AND column_name = 'poblacion'
      AND data_type = 'text'
  ) THEN
    RAISE EXCEPTION 'No se pudo preparar public.perfiles.poblacion';
  END IF;
END;
$check_schema$;

-- El cliente solo puede consultar y modificar su propio perfil según las
-- políticas RLS ya instaladas. No se concede acceso a anon ni se modifica el rol.
REVOKE ALL (poblacion) ON TABLE public.perfiles FROM PUBLIC, anon;
GRANT SELECT (poblacion), INSERT (poblacion), UPDATE (poblacion)
  ON TABLE public.perfiles TO authenticated;

-- Añade población a la respuesta administrativa del CRM sin exponerla a clientes.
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
      'poblacion',p.poblacion,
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

CREATE OR REPLACE FUNCTION public.frutall_crm_listar()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $fn$
DECLARE v_rol text;
BEGIN
  v_rol := public.frutall_rol_comercial();
  IF v_rol NOT IN ('admin','superadmin') THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Rol no autorizado para CRM';
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'clientes', COALESCE((
      SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id',p.id,'empresa',p.empresa,'contacto',p.contacto,'telefono',p.telefono,
        'direccion',p.direccion,'poblacion',p.poblacion,'cif',p.cif,
        'email',u.email,'fecha_alta',u.created_at,'fecha_cumpleanos',m.fecha_cumpleanos,
        'fecha_proxima_visita',m.fecha_proxima_visita,'notas',COALESCE(m.notas,''),
        'autorizado',COALESCE(c.autorizado,false),'tarjeta',COALESCE(c.tarjeta,false),
        'contra_entrega',COALESCE(c.contra_entrega,false),'aplazado',COALESCE(c.aplazado,false),
        'predeterminado',c.predeterminado)
        ORDER BY p.empresa NULLS LAST, p.contacto NULLS LAST, p.id)
      FROM public.perfiles p
      LEFT JOIN auth.users u ON u.id=p.id
      LEFT JOIN public.frutall_crm_clientes m ON m.cliente_id=p.id
      LEFT JOIN public.frutall_condiciones_comerciales c ON c.cliente_id=p.id
      WHERE p.rol::text='cliente'
    ), '[]'::jsonb),
    'recordatorios', COALESCE((
      SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id',r.id,'cliente_id',r.cliente_id,'empresa',p.empresa,'contacto',p.contacto,
        'titulo',r.titulo,'tipo',r.tipo,'fecha_recordatorio',r.fecha_recordatorio,
        'completado',r.completado)
        ORDER BY r.completado, r.fecha_recordatorio)
      FROM public.frutall_crm_recordatorios r
      JOIN public.perfiles p ON p.id=r.cliente_id AND p.rol::text='cliente'
      WHERE NOT r.completado OR r.completado_en >= pg_catalog.now() - interval '90 days'
    ), '[]'::jsonb)
  );
END;
$fn$;
REVOKE ALL ON FUNCTION public.frutall_crm_listar()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.frutall_crm_listar()
  TO authenticated;

COMMIT;
