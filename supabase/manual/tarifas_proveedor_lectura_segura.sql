-- Lectura restringida de tarifas de compra para el área de administración/almacén.
-- No abre políticas RLS ni concede acceso directo a la tabla.

CREATE OR REPLACE FUNCTION public.frutall_tarifas_proveedor_admin()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $fn$
DECLARE
  v_rol text;
BEGIN
  IF COALESCE(auth.role(), '') <> 'authenticated' OR auth.uid() IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Autenticación requerida';
  END IF;

  -- Esta RPC es de solo lectura. No llamar aquí a frutall_rol_comercial(),
  -- porque su SELECT ... FOR SHARE no se permite en una transacción read-only.
  SELECT pg_catalog.lower(pg_catalog.btrim(p.rol::text))
    INTO v_rol
  FROM public.perfiles AS p
  WHERE p.id = auth.uid();

  IF COALESCE(v_rol, '') NOT IN ('admin', 'superadmin', 'almacen') THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Rol no autorizado para leer tarifas de proveedor';
  END IF;

  RETURN COALESCE((
    SELECT pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', t.id,
        'referencia_id', t.referencia_id,
        'proveedor', t.proveedor,
        'precio_compra', t.precio_compra,
        'fecha', t.fecha,
        'observaciones', t.observaciones
      ) ORDER BY t.fecha DESC NULLS LAST, t.id DESC
    )
    FROM public.tarifas_proveedor AS t
  ), '[]'::jsonb);
END;
$fn$;

REVOKE ALL ON FUNCTION public.frutall_tarifas_proveedor_admin()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.frutall_tarifas_proveedor_admin()
  TO authenticated;
