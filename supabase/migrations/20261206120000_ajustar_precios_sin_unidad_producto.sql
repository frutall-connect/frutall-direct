BEGIN;

-- La tabla productos real no tiene columna unidad. La unidad de venta se
-- captura en la regla de precio del cliente y se conserva en esa regla.
CREATE OR REPLACE FUNCTION public.frutall_admin_productos_precios()
RETURNS TABLE (id uuid, nombre text, unidad text, precio numeric)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $fn$
BEGIN
  IF public.frutall_rol_comercial() NOT IN ('admin','superadmin') THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Rol no autorizado';
  END IF;

  RETURN QUERY
    SELECT p.id, p.nombre::text, NULL::text, p.precio::numeric
    FROM public.productos AS p
    ORDER BY p.nombre;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.frutall_guardar_precio_cliente(
  p_cliente_id uuid,p_producto_id uuid,p_precio numeric,p_unidad text,
  p_valido_desde date,p_valido_hasta date
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $fn$
DECLARE v_id uuid;
BEGIN
  IF public.frutall_rol_comercial() NOT IN ('admin','superadmin') THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Rol no autorizado';
  END IF;
  IF p_cliente_id IS NULL OR p_producto_id IS NULL OR p_precio IS NULL
    OR p_precio::text IN ('NaN','Infinity','-Infinity') OR p_precio<0.01
    OR p_precio>99999999.99 OR p_precio<>pg_catalog.round(p_precio,2)
    OR pg_catalog.btrim(COALESCE(p_unidad,''))='' OR p_valido_desde IS NULL
    OR (p_valido_hasta IS NOT NULL AND p_valido_hasta<p_valido_desde) THEN
    RAISE EXCEPTION 'Precio exacto inválido';
  END IF;

  PERFORM 1 FROM public.perfiles
  WHERE id=p_cliente_id AND rol::text='cliente' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Cliente inexistente'; END IF;

  PERFORM 1 FROM public.productos WHERE id=p_producto_id FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Artículo inexistente'; END IF;

  IF EXISTS (
    SELECT 1 FROM public.frutall_precios_exactos_cliente r
    WHERE r.cliente_id=p_cliente_id AND r.producto_id=p_producto_id AND r.activo
      AND pg_catalog.daterange(r.valido_desde,r.valido_hasta,'[]')
        && pg_catalog.daterange(p_valido_desde,p_valido_hasta,'[]')
  ) THEN
    RAISE EXCEPTION 'Ya existe un precio exacto activo para ese artículo en esas fechas';
  END IF;

  INSERT INTO public.frutall_precios_exactos_cliente
    (cliente_id,producto_id,precio,unidad,valido_desde,valido_hasta,activo,creado_por)
  VALUES (p_cliente_id,p_producto_id,p_precio,pg_catalog.btrim(p_unidad),
    p_valido_desde,p_valido_hasta,true,auth.uid())
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$fn$;

REVOKE ALL ON FUNCTION public.frutall_admin_productos_precios(),
  public.frutall_guardar_precio_cliente(uuid,uuid,numeric,text,date,date)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.frutall_admin_productos_precios(),
  public.frutall_guardar_precio_cliente(uuid,uuid,numeric,text,date,date)
  TO authenticated;

COMMIT;
