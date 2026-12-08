-- Permite que cada cliente consulte solo el historial de sus propios pedidos.
-- Administración y almacén conservan la lectura de cualquier pedido.
-- No modifica pedidos ni sus estados.

BEGIN;

DO $preflight$
BEGIN
  IF pg_catalog.to_regclass('public.pedidos') IS NULL
    OR pg_catalog.to_regclass('public.frutall_pedido_estados_log') IS NULL
    OR pg_catalog.to_regprocedure('public.frutall_rol_comercial()') IS NULL THEN
    RAISE EXCEPTION 'Faltan pedidos, historial de estados o la función de rol comercial';
  END IF;
END
$preflight$;

CREATE OR REPLACE FUNCTION public.frutall_historial_pedido(p_pedido_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $fn$
DECLARE
  v_rol text;
BEGIN
  IF p_pedido_id IS NULL THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Pedido no autorizado';
  END IF;

  v_rol := pg_catalog.lower(pg_catalog.btrim(public.frutall_rol_comercial()));
  IF v_rol NOT IN ('admin','superadmin','almacen')
    AND NOT EXISTS (
      SELECT 1 FROM public.pedidos p
      WHERE p.id=p_pedido_id AND p.usuario_id=auth.uid()
    ) THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Pedido no autorizado';
  END IF;

  RETURN COALESCE((
    SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'estado_anterior',g.estado_anterior,
      'estado_nuevo',g.estado_nuevo,
      'responsable_id',CASE WHEN v_rol IN ('admin','superadmin','almacen') THEN g.usuario_id ELSE NULL END,
      'responsable',CASE WHEN v_rol IN ('admin','superadmin','almacen') THEN pf.contacto ELSE NULL END,
      'creado_en',g.creado_en
    ) ORDER BY g.secuencia)
    FROM public.frutall_pedido_estados_log g
    LEFT JOIN public.perfiles pf ON pf.id=g.usuario_id
    WHERE g.pedido_id=p_pedido_id
  ), '[]'::jsonb);
END;
$fn$;

REVOKE ALL ON FUNCTION public.frutall_historial_pedido(uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.frutall_historial_pedido(uuid)
  TO authenticated;

COMMIT;
