-- Gestión segura de zonas/cámaras y posiciones de almacén desde Administración.
-- La tabla existente public.ubicaciones conserva el modelo codigo + tipo.
-- La eliminación se bloquea mientras haya productos asignados a la ubicación.
BEGIN;

CREATE OR REPLACE FUNCTION public.frutall_admin_ubicaciones_listar()
RETURNS TABLE(id bigint, codigo text, tipo text, productos_asignados bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET row_security = off
AS $fn$
DECLARE v_rol text;
BEGIN
  IF COALESCE(auth.role(), '') <> 'authenticated' OR auth.uid() IS NULL THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Autenticación requerida';
  END IF;
  SELECT pg_catalog.lower(pg_catalog.btrim(p.rol::text)) INTO v_rol
  FROM public.perfiles p WHERE p.id=auth.uid();
  IF v_rol IS NULL OR v_rol NOT IN ('admin','superadmin') THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Solo administración puede gestionar ubicaciones';
  END IF;
  RETURN QUERY
    SELECT u.id, u.codigo, u.tipo, pg_catalog.count(p.id)::bigint
    FROM public.ubicaciones u
    LEFT JOIN public.productos p ON p.ubicacion_id=u.id
    GROUP BY u.id, u.codigo, u.tipo
    ORDER BY u.tipo, u.codigo, u.id;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.frutall_admin_ubicacion_guardar(
  p_id bigint, p_codigo text, p_tipo text
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET row_security = off
AS $fn$
DECLARE v_rol text; v_id bigint;
BEGIN
  IF COALESCE(auth.role(), '') <> 'authenticated' OR auth.uid() IS NULL THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Autenticación requerida';
  END IF;
  SELECT pg_catalog.lower(pg_catalog.btrim(p.rol::text)) INTO v_rol
  FROM public.perfiles p WHERE p.id=auth.uid();
  IF v_rol IS NULL OR v_rol NOT IN ('admin','superadmin') THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Solo administración puede gestionar ubicaciones';
  END IF;
  IF NULLIF(pg_catalog.btrim(COALESCE(p_codigo,'')), '') IS NULL
    OR NULLIF(pg_catalog.btrim(COALESCE(p_tipo,'')), '') IS NULL
    OR pg_catalog.char_length(p_codigo)>80 OR pg_catalog.char_length(p_tipo)>120 THEN
    RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Indica la zona/cámara y el código de ubicación';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.ubicaciones u
    WHERE pg_catalog.lower(pg_catalog.btrim(u.codigo))=pg_catalog.lower(pg_catalog.btrim(p_codigo))
      AND pg_catalog.lower(pg_catalog.btrim(u.tipo))=pg_catalog.lower(pg_catalog.btrim(p_tipo))
      AND (p_id IS NULL OR u.id<>p_id)
  ) THEN
    RAISE EXCEPTION USING ERRCODE='23505', MESSAGE='Ya existe ese código dentro de esa zona/cámara';
  END IF;
  IF p_id IS NULL THEN
    INSERT INTO public.ubicaciones(codigo,tipo)
    VALUES (pg_catalog.btrim(p_codigo),pg_catalog.btrim(p_tipo))
    RETURNING id INTO v_id;
  ELSE
    UPDATE public.ubicaciones SET codigo=pg_catalog.btrim(p_codigo), tipo=pg_catalog.btrim(p_tipo)
    WHERE id=p_id RETURNING id INTO v_id;
    IF v_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='No se encontró esa ubicación'; END IF;
  END IF;
  RETURN pg_catalog.jsonb_build_object('ok',true,'id',v_id);
END;
$fn$;

CREATE OR REPLACE FUNCTION public.frutall_admin_ubicacion_eliminar(p_id bigint)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET row_security = off
AS $fn$
DECLARE v_rol text; v_total bigint;
BEGIN
  IF COALESCE(auth.role(), '') <> 'authenticated' OR auth.uid() IS NULL THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Autenticación requerida';
  END IF;
  SELECT pg_catalog.lower(pg_catalog.btrim(p.rol::text)) INTO v_rol
  FROM public.perfiles p WHERE p.id=auth.uid();
  IF v_rol IS NULL OR v_rol NOT IN ('admin','superadmin') THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Solo administración puede gestionar ubicaciones';
  END IF;
  PERFORM 1 FROM public.ubicaciones u WHERE u.id=p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='No se encontró esa ubicación'; END IF;
  SELECT pg_catalog.count(*) INTO v_total FROM public.productos p WHERE p.ubicacion_id=p_id;
  IF v_total>0 THEN
    RETURN pg_catalog.jsonb_build_object('ok',false,'productos_asignados',v_total);
  END IF;
  DELETE FROM public.ubicaciones WHERE id=p_id;
  RETURN pg_catalog.jsonb_build_object('ok',true,'productos_asignados',0);
END;
$fn$;

REVOKE ALL ON FUNCTION public.frutall_admin_ubicaciones_listar(),
  public.frutall_admin_ubicacion_guardar(bigint,text,text),
  public.frutall_admin_ubicacion_eliminar(bigint)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.frutall_admin_ubicaciones_listar(),
  public.frutall_admin_ubicacion_guardar(bigint,text,text),
  public.frutall_admin_ubicacion_eliminar(bigint)
  TO authenticated;

COMMIT;
