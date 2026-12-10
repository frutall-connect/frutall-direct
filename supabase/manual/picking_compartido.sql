-- Avance compartido de picking para FRUTALL Direct.
-- Ejecutar una vez en Supabase antes de desplegar la nueva pantalla.
-- Usa public.picking_items existente; no altera pedidos, líneas ni existencias.

DO $preflight$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.picking_items
    WHERE pedido_id IS NULL OR producto_id IS NULL
  ) THEN
    RAISE EXCEPTION 'picking_items contiene filas sin pedido_id o producto_id; no se aplicó ningún cambio.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.picking_items
    GROUP BY pedido_id, producto_id
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'picking_items contiene pares pedido/producto repetidos; no se aplicó ningún cambio.';
  END IF;
END;
$preflight$;

ALTER TABLE public.picking_items
  ALTER COLUMN pedido_id SET NOT NULL,
  ALTER COLUMN producto_id SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS picking_items_pedido_producto_uq
  ON public.picking_items (pedido_id, producto_id);

CREATE OR REPLACE FUNCTION public.frutall_picking_detalle_autorizado()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $fn$
BEGIN
  IF COALESCE(public.frutall_rol_comercial(), '') NOT IN ('admin', 'superadmin', 'almacen') THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Rol no autorizado';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.pedidos p
    JOIN public.lineas_pedido l ON l.pedido_id = p.id
    WHERE public.frutall_es_preparable(
      p.id, p.usuario_id, p.metodo_pago::text, p.pagado, p.estado::text
    )
    GROUP BY p.id, l.producto_id
    HAVING pg_catalog.sum(l.cantidad::numeric) > 9007199254740991
  ) THEN
    RAISE EXCEPTION 'Cantidad de picking fuera de rango';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.pedidos p
    JOIN public.lineas_pedido l ON l.pedido_id = p.id
    WHERE l.producto_id IS NULL
      AND public.frutall_es_preparable(
        p.id, p.usuario_id, p.metodo_pago::text, p.pagado, p.estado::text
      )
  ) THEN
    RAISE EXCEPTION 'Hay una línea de pedido preparable sin producto asociado';
  END IF;

  RETURN COALESCE((
    SELECT pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'pedido_id', x.pedido_id,
        'producto_id', x.producto_id,
        'nombre', x.nombre,
        'cantidad', x.cantidad,
        'preparado', x.preparado,
        'preparado_at', x.preparado_at
      ) ORDER BY x.nombre, x.pedido_id, x.producto_id
    )
    FROM (
      SELECT p.id AS pedido_id,
        l.producto_id,
        pg_catalog.min(l.nombre_producto) AS nombre,
        pg_catalog.sum(l.cantidad::numeric)::bigint AS cantidad,
        COALESCE(pi.preparado, false) AS preparado,
        pi.preparado_at
      FROM public.pedidos p
      JOIN public.lineas_pedido l ON l.pedido_id = p.id
      LEFT JOIN public.picking_items pi
        ON pi.pedido_id = p.id AND pi.producto_id = l.producto_id
      WHERE public.frutall_es_preparable(
        p.id, p.usuario_id, p.metodo_pago::text, p.pagado, p.estado::text
      )
      GROUP BY p.id, l.producto_id, pi.preparado, pi.preparado_at
    ) AS x
  ), '[]'::jsonb);
END;
$fn$;

CREATE OR REPLACE FUNCTION public.frutall_guardar_picking_item(
  p_pedido_id uuid,
  p_producto_id uuid,
  p_preparado boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $fn$
DECLARE
  v_rol text;
  v_usuario_id uuid;
  v_metodo_pago text;
  v_pagado boolean;
  v_estado text;
  v_preparado_at timestamptz;
BEGIN
  v_rol := public.frutall_rol_comercial();
  IF COALESCE(v_rol, '') NOT IN ('admin', 'superadmin', 'almacen') THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Rol no autorizado';
  END IF;
  IF p_pedido_id IS NULL OR p_producto_id IS NULL OR p_preparado IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Faltan datos de picking';
  END IF;

  SELECT p.usuario_id, p.metodo_pago::text, p.pagado, p.estado::text
    INTO v_usuario_id, v_metodo_pago, v_pagado, v_estado
  FROM public.pedidos p
  WHERE p.id = p_pedido_id
  FOR UPDATE;

  IF NOT FOUND OR NOT public.frutall_es_preparable(
    p_pedido_id, v_usuario_id, v_metodo_pago, v_pagado, v_estado
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'El pedido ya no está autorizado para preparación';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.lineas_pedido l
    WHERE l.pedido_id = p_pedido_id AND l.producto_id = p_producto_id
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'El producto no pertenece a ese pedido';
  END IF;

  v_preparado_at := CASE WHEN p_preparado THEN pg_catalog.now() ELSE NULL END;
  INSERT INTO public.picking_items AS pi (pedido_id, producto_id, preparado, preparado_at)
    VALUES (p_pedido_id, p_producto_id, p_preparado, v_preparado_at)
  ON CONFLICT (pedido_id, producto_id) DO UPDATE
    SET preparado = EXCLUDED.preparado,
        preparado_at = CASE
          WHEN EXCLUDED.preparado THEN COALESCE(pi.preparado_at, EXCLUDED.preparado_at)
          ELSE NULL
        END
  RETURNING pi.preparado_at INTO v_preparado_at;

  RETURN pg_catalog.jsonb_build_object(
    'pedido_id', p_pedido_id,
    'producto_id', p_producto_id,
    'preparado', p_preparado,
    'preparado_at', v_preparado_at
  );
END;
$fn$;

REVOKE ALL ON FUNCTION public.frutall_picking_detalle_autorizado()
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.frutall_guardar_picking_item(uuid, uuid, boolean)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.frutall_picking_detalle_autorizado()
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.frutall_guardar_picking_item(uuid, uuid, boolean)
  TO authenticated;
