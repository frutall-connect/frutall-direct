-- Bloquea el catálogo y las ofertas a usuarios sin autorización administrativa.
-- Ejecutar en Supabase SQL Editor del proyecto de producción.
-- No modifica productos, precios, ofertas ni pedidos.
BEGIN;

CREATE OR REPLACE FUNCTION public.frutall_puede_ver_catalogo()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $fn$
DECLARE
  v_rol text;
BEGIN
  IF COALESCE(auth.role(), '') <> 'authenticated' OR auth.uid() IS NULL THEN
    RETURN false;
  END IF;

  v_rol := pg_catalog.lower(pg_catalog.btrim(public.frutall_rol_comercial()));
  IF v_rol IN ('admin', 'superadmin', 'almacen') THEN
    RETURN true;
  END IF;
  IF v_rol <> 'cliente' THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.frutall_condiciones_comerciales c
    WHERE c.cliente_id = auth.uid()
      AND c.autorizado IS TRUE
  );
EXCEPTION WHEN OTHERS THEN
  -- Fail closed if profile or authorization checks fail.
  RETURN false;
END;
$fn$;

REVOKE ALL ON FUNCTION public.frutall_puede_ver_catalogo()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.frutall_puede_ver_catalogo() TO authenticated;

-- Capture authenticated SELECT access first, so removing PUBLIC's inherited
-- grant does not accidentally remove columns the current app already reads.
CREATE TEMP TABLE frutall_auth_select_productos ON COMMIT DROP AS
SELECT column_name, ordinal_position
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'productos'
  AND has_column_privilege('authenticated', 'public.productos', column_name, 'SELECT');

CREATE TEMP TABLE frutall_auth_select_ofertas ON COMMIT DROP AS
SELECT column_name, ordinal_position
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'ofertas_home'
  AND has_column_privilege('authenticated', 'public.ofertas_home', column_name, 'SELECT');

REVOKE SELECT ON TABLE public.productos FROM PUBLIC, anon;
REVOKE SELECT ON TABLE public.ofertas_home FROM PUBLIC, anon;

DO $remove_public_column_grants$
DECLARE v_columnas text;
BEGIN
  SELECT pg_catalog.string_agg(pg_catalog.format('%I', column_name), ', ' ORDER BY ordinal_position)
    INTO v_columnas FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'productos';
  IF v_columnas IS NOT NULL THEN
    EXECUTE 'REVOKE SELECT (' || v_columnas || ') ON TABLE public.productos FROM PUBLIC, anon';
  END IF;

  SELECT pg_catalog.string_agg(pg_catalog.format('%I', column_name), ', ' ORDER BY ordinal_position)
    INTO v_columnas FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'ofertas_home';
  IF v_columnas IS NOT NULL THEN
    EXECUTE 'REVOKE SELECT (' || v_columnas || ') ON TABLE public.ofertas_home FROM PUBLIC, anon';
  END IF;
END;
$remove_public_column_grants$;

DO $restore_authenticated_select$
DECLARE v_columnas text;
BEGIN
  SELECT pg_catalog.string_agg(pg_catalog.format('%I', column_name), ', ' ORDER BY ordinal_position)
    INTO v_columnas FROM pg_temp.frutall_auth_select_productos;
  IF v_columnas IS NOT NULL THEN
    EXECUTE 'GRANT SELECT (' || v_columnas || ') ON TABLE public.productos TO authenticated';
  END IF;

  SELECT pg_catalog.string_agg(pg_catalog.format('%I', column_name), ', ' ORDER BY ordinal_position)
    INTO v_columnas FROM pg_temp.frutall_auth_select_ofertas;
  IF v_columnas IS NOT NULL THEN
    EXECUTE 'GRANT SELECT (' || v_columnas || ') ON TABLE public.ofertas_home TO authenticated';
  END IF;
END;
$restore_authenticated_select$;

ALTER TABLE public.productos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ofertas_home ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS frutall_catalogo_autorizado_select ON public.productos;
DROP POLICY IF EXISTS frutall_catalogo_authenticated_select ON public.productos;
CREATE POLICY frutall_catalogo_authenticated_select
  ON public.productos AS PERMISSIVE FOR SELECT TO authenticated
  USING (true);
CREATE POLICY frutall_catalogo_autorizado_select
  ON public.productos AS RESTRICTIVE FOR SELECT TO authenticated
  USING (public.frutall_puede_ver_catalogo());

DROP POLICY IF EXISTS frutall_ofertas_autorizadas_select ON public.ofertas_home;
DROP POLICY IF EXISTS frutall_ofertas_authenticated_select ON public.ofertas_home;
CREATE POLICY frutall_ofertas_authenticated_select
  ON public.ofertas_home AS PERMISSIVE FOR SELECT TO authenticated
  USING (true);
CREATE POLICY frutall_ofertas_autorizadas_select
  ON public.ofertas_home AS RESTRICTIVE FOR SELECT TO authenticated
  USING (public.frutall_puede_ver_catalogo());

CREATE OR REPLACE FUNCTION public.frutall_mis_precios()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $fn$
DECLARE v_cliente uuid := auth.uid();
BEGIN
  IF public.frutall_rol_comercial() <> 'cliente' THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Solo los clientes pueden consultar sus precios';
  END IF;
  IF NOT public.frutall_puede_ver_catalogo() THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'La cuenta está pendiente de autorización comercial';
  END IF;
  RETURN COALESCE((
    SELECT pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'producto_id', p.id,
        'precio', public.frutall_precio_cliente(v_cliente, p.id, p.precio)
      ) ORDER BY p.id
    )
    FROM public.productos p
    WHERE p.precio IS NOT NULL
      AND p.precio::text NOT IN ('NaN', 'Infinity', '-Infinity')
      AND p.precio > 0
  ), '[]'::jsonb);
END;
$fn$;

REVOKE ALL ON FUNCTION public.frutall_mis_precios()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.frutall_mis_precios() TO authenticated;

COMMIT;
