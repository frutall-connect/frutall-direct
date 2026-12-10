BEGIN;

-- CRM comercial privado: metadatos de seguimiento y recordatorios.
-- Ejecutar solo en el proyecto FRUTALL después de revisar el esquema.
DO $preflight$
BEGIN
  IF CURRENT_USER <> 'postgres' THEN
    RAISE EXCEPTION 'Ejecuta esta ampliación desde el SQL Editor con el propietario de Supabase (postgres), para que las RPC puedan respetar el RLS cerrado';
  END IF;
  IF pg_catalog.to_regprocedure('public.frutall_rol_comercial()') IS NULL THEN
    RAISE EXCEPTION 'No existe public.frutall_rol_comercial(); instala primero las funciones de permisos comerciales';
  END IF;
  IF pg_catalog.to_regclass('public.frutall_condiciones_comerciales') IS NULL THEN
    RAISE EXCEPTION 'No existe public.frutall_condiciones_comerciales; revisa la instalación comercial antes de instalar el CRM';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='perfiles' AND column_name='id' AND data_type='uuid'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='perfiles' AND column_name='rol'
  ) THEN
    RAISE EXCEPTION 'El esquema de public.perfiles no coincide con el requisito del CRM';
  END IF;
END;
$preflight$;

CREATE TABLE IF NOT EXISTS public.frutall_crm_clientes (
  cliente_id uuid PRIMARY KEY REFERENCES public.perfiles(id) ON DELETE CASCADE,
  fecha_cumpleanos date,
  fecha_proxima_visita date,
  notas text NOT NULL DEFAULT '',
  actualizado_por uuid,
  actualizado_en timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT frutall_crm_notas_longitud CHECK (pg_catalog.char_length(notas) <= 5000)
);

CREATE TABLE IF NOT EXISTS public.frutall_crm_recordatorios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cliente_id uuid NOT NULL REFERENCES public.perfiles(id) ON DELETE CASCADE,
  titulo text NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('seguimiento','llamada','visita','cumpleanos','otro')),
  fecha_recordatorio timestamptz NOT NULL,
  completado boolean NOT NULL DEFAULT false,
  creado_por uuid,
  creado_en timestamptz NOT NULL DEFAULT pg_catalog.now(),
  completado_en timestamptz,
  CONSTRAINT frutall_crm_titulo_longitud CHECK (pg_catalog.char_length(pg_catalog.btrim(titulo)) BETWEEN 1 AND 200)
);

CREATE INDEX IF NOT EXISTS frutall_crm_recordatorios_pendientes_idx
  ON public.frutall_crm_recordatorios (fecha_recordatorio)
  WHERE completado = false;
CREATE INDEX IF NOT EXISTS frutall_crm_recordatorios_cliente_idx
  ON public.frutall_crm_recordatorios (cliente_id, fecha_recordatorio DESC);

ALTER TABLE public.frutall_crm_clientes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.frutall_crm_clientes FORCE ROW LEVEL SECURITY;
ALTER TABLE public.frutall_crm_recordatorios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.frutall_crm_recordatorios FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.frutall_crm_clientes, public.frutall_crm_recordatorios
  FROM PUBLIC, anon, authenticated, service_role;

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
        'direccion',p.direccion,'cif',p.cif,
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

CREATE OR REPLACE FUNCTION public.frutall_crm_guardar_cliente(
  p_cliente_id uuid,
  p_fecha_cumpleanos date,
  p_fecha_proxima_visita date,
  p_notas text
)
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
  IF p_cliente_id IS NULL OR pg_catalog.char_length(COALESCE(p_notas,'')) > 5000 THEN
    RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Datos de CRM no válidos';
  END IF;
  PERFORM 1 FROM public.perfiles WHERE id=p_cliente_id AND rol::text='cliente' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Cliente inexistente'; END IF;

  INSERT INTO public.frutall_crm_clientes (
    cliente_id,fecha_cumpleanos,fecha_proxima_visita,notas,actualizado_por,actualizado_en
  ) VALUES (
    p_cliente_id,p_fecha_cumpleanos,p_fecha_proxima_visita,COALESCE(p_notas,''),auth.uid(),pg_catalog.now()
  ) ON CONFLICT (cliente_id) DO UPDATE SET
    fecha_cumpleanos=EXCLUDED.fecha_cumpleanos,
    fecha_proxima_visita=EXCLUDED.fecha_proxima_visita,
    notas=EXCLUDED.notas,
    actualizado_por=EXCLUDED.actualizado_por,
    actualizado_en=EXCLUDED.actualizado_en;

  RETURN pg_catalog.jsonb_build_object('ok',true);
END;
$fn$;

CREATE OR REPLACE FUNCTION public.frutall_crm_crear_recordatorio(
  p_cliente_id uuid,
  p_titulo text,
  p_tipo text,
  p_fecha_recordatorio timestamptz
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $fn$
DECLARE v_rol text; v_id uuid;
BEGIN
  v_rol := public.frutall_rol_comercial();
  IF v_rol NOT IN ('admin','superadmin') THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Rol no autorizado para CRM';
  END IF;
  IF p_cliente_id IS NULL OR p_fecha_recordatorio IS NULL
    OR p_tipo NOT IN ('seguimiento','llamada','visita','cumpleanos','otro')
    OR pg_catalog.char_length(pg_catalog.btrim(COALESCE(p_titulo,''))) NOT BETWEEN 1 AND 200 THEN
    RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Recordatorio no válido';
  END IF;
  PERFORM 1 FROM public.perfiles WHERE id=p_cliente_id AND rol::text='cliente';
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Cliente inexistente'; END IF;

  INSERT INTO public.frutall_crm_recordatorios (
    cliente_id,titulo,tipo,fecha_recordatorio,creado_por
  ) VALUES (
    p_cliente_id,pg_catalog.btrim(p_titulo),p_tipo,p_fecha_recordatorio,auth.uid()
  ) RETURNING id INTO v_id;
  RETURN pg_catalog.jsonb_build_object('ok',true,'id',v_id);
END;
$fn$;

CREATE OR REPLACE FUNCTION public.frutall_crm_completar_recordatorio(p_recordatorio_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $fn$
DECLARE v_rol text; v_filas integer;
BEGIN
  v_rol := public.frutall_rol_comercial();
  IF v_rol NOT IN ('admin','superadmin') THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Rol no autorizado para CRM';
  END IF;
  UPDATE public.frutall_crm_recordatorios
  SET completado=true,completado_en=pg_catalog.now()
  WHERE id=p_recordatorio_id AND NOT completado;
  GET DIAGNOSTICS v_filas = ROW_COUNT;
  IF v_filas <> 1 THEN RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Recordatorio inexistente o ya completado'; END IF;
  RETURN pg_catalog.jsonb_build_object('ok',true);
END;
$fn$;

REVOKE ALL ON FUNCTION public.frutall_crm_listar(),
  public.frutall_crm_guardar_cliente(uuid,date,date,text),
  public.frutall_crm_crear_recordatorio(uuid,text,text,timestamptz),
  public.frutall_crm_completar_recordatorio(uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.frutall_crm_listar(),
  public.frutall_crm_guardar_cliente(uuid,date,date,text),
  public.frutall_crm_crear_recordatorio(uuid,text,text,timestamptz),
  public.frutall_crm_completar_recordatorio(uuid)
  TO authenticated;

COMMIT;
