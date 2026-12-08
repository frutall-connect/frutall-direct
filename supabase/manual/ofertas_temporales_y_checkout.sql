-- Ofertas temporales, precio acordado por cliente y disponibilidad real en checkout.
-- Ejecutar una vez en SQL Editor de Supabase. Esta migración no altera tarifas
-- habituales ni pedidos ya existentes.

BEGIN;

DO $preflight$
BEGIN
  IF pg_catalog.to_regclass('public.ofertas_home') IS NULL THEN
    RAISE EXCEPTION 'No existe public.ofertas_home';
  END IF;
  IF pg_catalog.to_regprocedure('public.frutall_precio_cliente(uuid,uuid,numeric)') IS NULL
     OR pg_catalog.to_regprocedure('public.frutall_crear_pedido(uuid,text,jsonb,bigint)') IS NULL THEN
    RAISE EXCEPTION 'Faltan las funciones actuales de precios por cliente o checkout';
  END IF;
END
$preflight$;

ALTER TABLE public.ofertas_home
  ADD COLUMN IF NOT EXISTS precio_referencia numeric,
  ADD COLUMN IF NOT EXISTS inicio_at timestamptz,
  ADD COLUMN IF NOT EXISTS fin_at timestamptz;

-- Las ofertas anteriores no tenían duración verificable: se dejan vencidas para
-- evitar que una promoción antigua siga vigente indefinidamente. Podrán recrearse.
UPDATE public.ofertas_home o
SET precio_referencia = COALESCE(o.precio_referencia, p.precio),
    inicio_at = COALESCE(o.inicio_at, pg_catalog.clock_timestamp() - interval '1 second'),
    fin_at = COALESCE(o.fin_at, pg_catalog.clock_timestamp())
FROM public.productos p
WHERE p.id = o.producto_id
  AND (o.precio_referencia IS NULL OR o.inicio_at IS NULL OR o.fin_at IS NULL);

UPDATE public.ofertas_home
SET activa = false
WHERE fin_at IS NOT NULL AND fin_at <= pg_catalog.clock_timestamp();

ALTER TABLE public.ofertas_home
  ALTER COLUMN inicio_at SET DEFAULT pg_catalog.clock_timestamp(),
  ALTER COLUMN fin_at SET DEFAULT (pg_catalog.clock_timestamp() + interval '24 hours');

DO $constraint$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conrelid = 'public.ofertas_home'::regclass
      AND conname = 'ofertas_home_fechas_validas'
  ) THEN
    ALTER TABLE public.ofertas_home
      ADD CONSTRAINT ofertas_home_fechas_validas
      CHECK (inicio_at IS NULL OR fin_at IS NULL OR fin_at > inicio_at);
  END IF;
END
$constraint$;

-- El precio exacto del cliente prevalece. Si no tiene uno, la oferta vigente
-- sustituye al ajuste porcentual general; ambos descuentos no se acumulan.
CREATE OR REPLACE FUNCTION public.frutall_precio_cliente(
  p_cliente_id uuid,
  p_producto_id uuid,
  p_tarifa numeric
)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $fn$
DECLARE
  v_instante timestamptz := pg_catalog.clock_timestamp();
  v_fecha date := (v_instante AT TIME ZONE 'Europe/Madrid')::date;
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
  WHERE r.cliente_id = p_cliente_id AND r.producto_id = p_producto_id AND r.activo
    AND r.valido_desde <= v_fecha AND (r.valido_hasta IS NULL OR r.valido_hasta >= v_fecha)
  ORDER BY r.valido_desde DESC, r.creado_en DESC, r.id DESC
  LIMIT 1;
  IF FOUND THEN RETURN v_precio; END IF;

  SELECT o.precio_oferta INTO v_precio
  FROM public.ofertas_home o
  JOIN public.productos p ON p.id = o.producto_id
  WHERE o.producto_id = p_producto_id AND o.activa IS TRUE
    AND o.inicio_at <= v_instante AND o.fin_at > v_instante
    AND o.precio_oferta > 0 AND o.precio_referencia > o.precio_oferta
    AND p.disponible IS TRUE AND p.precio > 0 AND p.stock > 0
    AND o.precio_oferta < p.precio
  ORDER BY o.inicio_at DESC, o.id DESC
  LIMIT 1;
  -- Keep the campaign price available while calculating a client's percentage
  -- adjustment, then use whichever independent price is lower (never stack them).
  SELECT r.porcentaje INTO v_porcentaje
  FROM public.frutall_ajustes_porcentuales_cliente r
  WHERE r.cliente_id = p_cliente_id AND r.activo
    AND r.valido_desde <= v_fecha AND (r.valido_hasta IS NULL OR r.valido_hasta >= v_fecha)
  ORDER BY r.valido_desde DESC, r.creado_en DESC, r.id DESC
  LIMIT 1;
  IF FOUND THEN
    v_resultado := pg_catalog.round(p_tarifa * (100 + v_porcentaje) / 100, 2);
  ELSE
    v_resultado := pg_catalog.round(p_tarifa, 2);
  END IF;
  IF v_precio IS NOT NULL AND v_precio < v_resultado THEN
    v_resultado := pg_catalog.round(v_precio, 2);
  END IF;
  IF v_resultado < 0.01 THEN v_resultado := 0.01; END IF;
  IF v_resultado > 99999999.99 THEN
    RAISE EXCEPTION 'El precio personalizado queda fuera de rango';
  END IF;
  RETURN v_resultado;
END;
$fn$;

-- Checkout vuelve a comprobar el stock en Supabase, no confía en el carrito.
DO $patch_checkout$
DECLARE
  v_definition text;
  v_old_select constant text := 'SELECT id,nombre,precio,disponible INTO v_producto_row FROM public.productos';
  v_new_select constant text := 'SELECT id,nombre,precio,disponible,stock INTO v_producto_row FROM public.productos';
  v_old_check constant text := 'OR v_producto_row.precio <= 0 THEN';
  v_new_check constant text := 'OR v_producto_row.precio <= 0 OR v_producto_row.stock IS NULL OR v_producto_row.stock < v_cantidad THEN';
BEGIN
  v_definition := pg_catalog.pg_get_functiondef(
    'public.frutall_crear_pedido(uuid,text,jsonb,bigint)'::pg_catalog.regprocedure
  );

  IF pg_catalog.strpos(v_definition, v_old_select) > 0 THEN
    v_definition := pg_catalog.replace(v_definition, v_old_select, v_new_select);
  ELSIF pg_catalog.strpos(v_definition, v_new_select) = 0 THEN
    RAISE EXCEPTION 'No se reconoce la consulta de productos de frutall_crear_pedido';
  END IF;

  IF pg_catalog.strpos(v_definition, v_old_check) > 0 THEN
    v_definition := pg_catalog.replace(v_definition, v_old_check, v_new_check);
  ELSIF pg_catalog.strpos(v_definition, v_new_check) = 0 THEN
    RAISE EXCEPTION 'No se reconoce la validación de producto de frutall_crear_pedido';
  END IF;

  EXECUTE v_definition;
END
$patch_checkout$;

COMMIT;
