BEGIN;

-- Reparación transaccional de precios personalizados, adaptada al esquema real de productos.
-- Estado comprobado: faltan tablas y funciones; ya existe frutall_guardar_precio_cliente.

CREATE TABLE public.frutall_ajustes_porcentuales_cliente (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  cliente_id uuid NOT NULL REFERENCES public.perfiles(id) ON DELETE CASCADE,
  porcentaje numeric NOT NULL CHECK (
    porcentaje::text NOT IN ('NaN','Infinity','-Infinity')
    AND porcentaje > -100 AND porcentaje <= 10000
  ),
  valido_desde date NOT NULL DEFAULT CURRENT_DATE,
  valido_hasta date,
  activo boolean NOT NULL DEFAULT true,
  creado_por uuid REFERENCES public.perfiles(id) ON DELETE SET NULL,
  creado_en timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CHECK (valido_hasta IS NULL OR valido_hasta >= valido_desde)
);

CREATE INDEX IF NOT EXISTS frutall_ajustes_porcentuales_cliente_lookup
  ON public.frutall_ajustes_porcentuales_cliente(cliente_id, activo, valido_desde DESC);

CREATE TABLE public.frutall_precios_exactos_cliente (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  cliente_id uuid NOT NULL REFERENCES public.perfiles(id) ON DELETE CASCADE,
  producto_id uuid NOT NULL REFERENCES public.productos(id) ON DELETE RESTRICT,
  precio numeric NOT NULL CHECK (
    precio::text NOT IN ('NaN','Infinity','-Infinity')
    AND precio >= 0.01 AND precio <= 99999999.99
    AND precio = pg_catalog.round(precio, 2)
  ),
  unidad text NOT NULL CHECK (pg_catalog.btrim(unidad) <> ''),
  valido_desde date NOT NULL DEFAULT CURRENT_DATE,
  valido_hasta date,
  activo boolean NOT NULL DEFAULT true,
  creado_por uuid REFERENCES public.perfiles(id) ON DELETE SET NULL,
  creado_en timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CHECK (valido_hasta IS NULL OR valido_hasta >= valido_desde)
);

CREATE INDEX IF NOT EXISTS frutall_precios_exactos_cliente_lookup
  ON public.frutall_precios_exactos_cliente(cliente_id, producto_id, activo, valido_desde DESC);

REVOKE ALL ON public.frutall_ajustes_porcentuales_cliente,
  public.frutall_precios_exactos_cliente FROM PUBLIC, anon, authenticated, service_role;
ALTER TABLE public.frutall_ajustes_porcentuales_cliente ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.frutall_precios_exactos_cliente ENABLE ROW LEVEL SECURITY;

DO $private_acl$
DECLARE r record; a record;
BEGIN
  FOR r IN SELECT unnest(ARRAY[
    'public.frutall_ajustes_porcentuales_cliente',
    'public.frutall_precios_exactos_cliente'
  ]) AS tabla LOOP
    FOR a IN SELECT unnest(ARRAY['anon','authenticated','service_role']) AS rol LOOP
      IF pg_catalog.has_table_privilege(a.rol,r.tabla,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
        OR pg_catalog.has_any_column_privilege(a.rol,r.tabla,'SELECT,INSERT,UPDATE,REFERENCES') THEN
        RAISE EXCEPTION 'Unsafe inherited privilege on % for %',r.tabla,a.rol;
      END IF;
    END LOOP;
  END LOOP;
END;
$private_acl$;

CREATE OR REPLACE FUNCTION public.frutall_precio_cliente(p_cliente_id uuid,p_producto_id uuid,p_tarifa numeric)
RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $fn$
DECLARE
  v_fecha date := (pg_catalog.clock_timestamp() AT TIME ZONE 'Europe/Madrid')::date;
  v_precio numeric;
  v_porcentaje numeric;
  v_resultado numeric;
BEGIN
  IF p_cliente_id IS NULL OR p_cliente_id IS DISTINCT FROM auth.uid()
    OR p_producto_id IS NULL OR p_tarifa IS NULL
    OR p_tarifa::text IN ('NaN','Infinity','-Infinity') OR p_tarifa <= 0 THEN
    RAISE EXCEPTION 'Datos de precio inválidos';
  END IF;

  SELECT r.precio INTO v_precio
  FROM public.frutall_precios_exactos_cliente r
  WHERE r.cliente_id=p_cliente_id AND r.producto_id=p_producto_id AND r.activo
    AND r.valido_desde<=v_fecha AND (r.valido_hasta IS NULL OR r.valido_hasta>=v_fecha)
  ORDER BY r.valido_desde DESC,r.creado_en DESC,r.id DESC
  LIMIT 1;
  IF FOUND THEN RETURN v_precio; END IF;

  SELECT r.porcentaje INTO v_porcentaje
  FROM public.frutall_ajustes_porcentuales_cliente r
  WHERE r.cliente_id=p_cliente_id AND r.activo
    AND r.valido_desde<=v_fecha AND (r.valido_hasta IS NULL OR r.valido_hasta>=v_fecha)
  ORDER BY r.valido_desde DESC,r.creado_en DESC,r.id DESC
  LIMIT 1;
  IF FOUND THEN
    v_resultado := pg_catalog.round(p_tarifa*(100+v_porcentaje)/100,2);
  ELSE
    v_resultado := pg_catalog.round(p_tarifa,2);
  END IF;
  -- Currency is denominated in cents; a very large discount bottoms out at one cent.
  IF v_resultado < 0.01 THEN v_resultado := 0.01; END IF;
  IF v_resultado > 99999999.99 THEN
    RAISE EXCEPTION 'El precio personalizado queda fuera de rango';
  END IF;
  RETURN v_resultado;
END;
$fn$;
REVOKE ALL ON FUNCTION public.frutall_precio_cliente(uuid,uuid,numeric)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.frutall_mis_precios()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $fn$
DECLARE v_cliente uuid := auth.uid();
BEGIN
  IF public.frutall_rol_comercial() <> 'cliente' THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Solo los clientes pueden consultar sus precios';
  END IF;
  RETURN COALESCE((
    SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'producto_id',p.id,'precio',public.frutall_precio_cliente(v_cliente,p.id,p.precio)) ORDER BY p.id)
    FROM public.productos p
    WHERE p.precio IS NOT NULL AND p.precio::text NOT IN ('NaN','Infinity','-Infinity') AND p.precio>0
  ),'[]'::jsonb);
END;
$fn$;

CREATE OR REPLACE FUNCTION public.frutall_admin_precios_cliente(p_cliente_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $fn$
BEGIN
  IF public.frutall_rol_comercial() NOT IN ('admin','superadmin') THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Rol no autorizado';
  END IF;
  IF p_cliente_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.perfiles p WHERE p.id=p_cliente_id AND p.rol::text='cliente'
  ) THEN RAISE EXCEPTION 'Cliente inexistente'; END IF;
  RETURN pg_catalog.jsonb_build_object(
    'ajustes',COALESCE((SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id',a.id,'porcentaje',a.porcentaje,'valido_desde',a.valido_desde,
      'valido_hasta',a.valido_hasta,'activo',a.activo,'creado_en',a.creado_en)
      ORDER BY a.valido_desde DESC,a.creado_en DESC)
      FROM public.frutall_ajustes_porcentuales_cliente a WHERE a.cliente_id=p_cliente_id),'[]'::jsonb),
    'precios',COALESCE((SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id',r.id,'producto_id',r.producto_id,'producto',p.nombre,'precio',r.precio,
      'unidad',r.unidad,'valido_desde',r.valido_desde,'valido_hasta',r.valido_hasta,
      'activo',r.activo,'creado_en',r.creado_en)
      ORDER BY p.nombre,r.valido_desde DESC,r.creado_en DESC)
      FROM public.frutall_precios_exactos_cliente r
      JOIN public.productos p ON p.id=r.producto_id WHERE r.cliente_id=p_cliente_id),'[]'::jsonb)
  );
END;
$fn$;

CREATE OR REPLACE FUNCTION public.frutall_guardar_ajuste_cliente(
  p_cliente_id uuid,p_porcentaje numeric,p_valido_desde date,p_valido_hasta date
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $fn$
DECLARE v_id uuid;
BEGIN
  IF public.frutall_rol_comercial() NOT IN ('admin','superadmin') THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Rol no autorizado';
  END IF;
  IF p_cliente_id IS NULL OR p_porcentaje IS NULL OR p_porcentaje::text IN ('NaN','Infinity','-Infinity')
    OR p_porcentaje<=-100 OR p_porcentaje>10000 OR p_valido_desde IS NULL
    OR (p_valido_hasta IS NOT NULL AND p_valido_hasta<p_valido_desde) THEN
    RAISE EXCEPTION 'Ajuste porcentual inválido';
  END IF;
  PERFORM 1 FROM public.perfiles WHERE id=p_cliente_id AND rol::text='cliente' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Cliente inexistente'; END IF;
  IF EXISTS (SELECT 1 FROM public.frutall_ajustes_porcentuales_cliente a
    WHERE a.cliente_id=p_cliente_id AND a.activo
      AND pg_catalog.daterange(a.valido_desde,a.valido_hasta,'[]')
        && pg_catalog.daterange(p_valido_desde,p_valido_hasta,'[]')) THEN
    RAISE EXCEPTION 'Ya existe un ajuste activo con fechas que se solapan';
  END IF;
  INSERT INTO public.frutall_ajustes_porcentuales_cliente
    (cliente_id,porcentaje,valido_desde,valido_hasta,activo,creado_por)
  VALUES (p_cliente_id,p_porcentaje,p_valido_desde,p_valido_hasta,true,auth.uid())
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.frutall_guardar_precio_cliente(
  p_cliente_id uuid,p_producto_id uuid,p_precio numeric,p_unidad text,
  p_valido_desde date,p_valido_hasta date
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $fn$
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
  PERFORM 1 FROM public.perfiles WHERE id=p_cliente_id AND rol::text='cliente' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Cliente inexistente'; END IF;
  PERFORM 1 FROM public.productos WHERE id=p_producto_id FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Artículo inexistente'; END IF;
  IF EXISTS (SELECT 1 FROM public.frutall_precios_exactos_cliente r
    WHERE r.cliente_id=p_cliente_id AND r.producto_id=p_producto_id AND r.activo
      AND pg_catalog.daterange(r.valido_desde,r.valido_hasta,'[]')
        && pg_catalog.daterange(p_valido_desde,p_valido_hasta,'[]')) THEN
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

CREATE OR REPLACE FUNCTION public.frutall_desactivar_regla_precio_cliente(p_tipo text,p_regla_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $fn$
DECLARE v_actualizadas integer;
BEGIN
  IF public.frutall_rol_comercial() NOT IN ('admin','superadmin') THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Rol no autorizado';
  END IF;
  IF p_regla_id IS NULL OR p_tipo IS NULL OR p_tipo NOT IN ('porcentaje','exacto') THEN RAISE EXCEPTION 'Regla inválida'; END IF;
  IF p_tipo='porcentaje' THEN
    UPDATE public.frutall_ajustes_porcentuales_cliente SET activo=false
      WHERE id=p_regla_id AND activo;
  ELSE
    UPDATE public.frutall_precios_exactos_cliente SET activo=false
      WHERE id=p_regla_id AND activo;
  END IF;
  GET DIAGNOSTICS v_actualizadas = ROW_COUNT;
  IF v_actualizadas<>1 THEN RAISE EXCEPTION 'La regla no existe o ya estaba desactivada'; END IF;
  RETURN true;
END;
$fn$;

-- Customer checkout recalculates the effective amount inside the existing
-- protected transaction. A browser cannot send a trusted unit price.
DO $patch_checkout$
DECLARE
  v_definition text;
  v_old constant text := 'v_precio := pg_catalog.round(v_producto_row.precio*100);';
  v_new constant text := 'v_precio := pg_catalog.round(public.frutall_precio_cliente(v_user,v_producto,v_producto_row.precio)*100);';
BEGIN
  v_definition := pg_catalog.pg_get_functiondef('public.frutall_crear_pedido(uuid,text,jsonb,bigint)'::pg_catalog.regprocedure);
  IF v_definition IS NULL OR pg_catalog.length(v_definition)-pg_catalog.length(pg_catalog.replace(v_definition,v_old,''))
      <> pg_catalog.length(v_old) THEN
    RAISE EXCEPTION 'Checkout function does not match the reviewed price calculation; aborting migration';
  END IF;
  EXECUTE pg_catalog.replace(v_definition,v_old,v_new);
END;
$patch_checkout$;

REVOKE ALL ON FUNCTION public.frutall_mis_precios(),
  public.frutall_admin_precios_cliente(uuid),
  public.frutall_guardar_ajuste_cliente(uuid,numeric,date,date),
  public.frutall_guardar_precio_cliente(uuid,uuid,numeric,text,date,date),
  public.frutall_desactivar_regla_precio_cliente(text,uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.frutall_mis_precios(),
  public.frutall_admin_precios_cliente(uuid),
  public.frutall_guardar_ajuste_cliente(uuid,numeric,date,date),
  public.frutall_guardar_precio_cliente(uuid,uuid,numeric,text,date,date),
  public.frutall_desactivar_regla_precio_cliente(text,uuid)
  TO authenticated;

-- El esquema real no guarda unidad en productos: se devuelve NULL y la unidad
-- se captura en cada precio exacto del cliente.
CREATE OR REPLACE FUNCTION public.frutall_admin_productos_precios()
RETURNS TABLE (id uuid, nombre text, unidad text, precio numeric)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $fn$
BEGIN
  IF public.frutall_rol_comercial() NOT IN ('admin','superadmin') THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Rol no autorizado';
  END IF;
  RETURN QUERY
    SELECT p.id,p.nombre::text,NULL::text,p.precio::numeric
    FROM public.productos p ORDER BY p.nombre;
END;
$fn$;
REVOKE ALL ON FUNCTION public.frutall_admin_productos_precios()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.frutall_admin_productos_precios()
  TO authenticated;
COMMIT;
NOTIFY pgrst, 'reload schema';
