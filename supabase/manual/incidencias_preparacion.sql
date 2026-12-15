-- Incidencias de preparación: faltantes, peso/cantidad real y sustituciones.
-- Ejecutar en Supabase SQL Editor. No modifica pedidos, líneas ni cargos.
BEGIN;

CREATE TABLE IF NOT EXISTS public.frutall_incidencias_preparacion (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pedido_id uuid NOT NULL REFERENCES public.pedidos(id) ON DELETE CASCADE,
  producto_id uuid NOT NULL REFERENCES public.productos(id) ON DELETE RESTRICT,
  tipo text NOT NULL CHECK (tipo IN ('sin_stock','cantidad_distinta','sustitucion')),
  cantidad_solicitada numeric(14,3) NOT NULL CHECK (cantidad_solicitada > 0),
  cantidad_propuesta numeric(14,3) NOT NULL CHECK (cantidad_propuesta >= 0),
  producto_sustituto_id uuid REFERENCES public.productos(id) ON DELETE RESTRICT,
  motivo text NOT NULL CHECK (length(btrim(motivo)) BETWEEN 3 AND 500),
  precio_unitario_original numeric(14,4) NOT NULL CHECK (precio_unitario_original >= 0),
  precio_unitario_propuesto numeric(14,4) NOT NULL CHECK (precio_unitario_propuesto >= 0),
  subtotal_original numeric(14,2) NOT NULL CHECK (subtotal_original >= 0),
  subtotal_propuesto numeric(14,2) NOT NULL CHECK (subtotal_propuesto >= 0),
  diferencia_estimada numeric(14,2) NOT NULL,
  estado text NOT NULL DEFAULT 'pendiente_cliente'
    CHECK (estado IN ('pendiente_cliente','aceptada','rechazada','resuelta','cancelada')),
  creado_por uuid NOT NULL REFERENCES auth.users(id),
  creado_en timestamptz NOT NULL DEFAULT now(),
  respondido_por uuid REFERENCES auth.users(id),
  respondido_en timestamptz,
  decision_cliente boolean,
  cerrado_por uuid REFERENCES auth.users(id),
  cerrado_en timestamptz,
  resolucion text
);

CREATE UNIQUE INDEX IF NOT EXISTS frutall_incidencia_abierta_pedido_producto_uq
  ON public.frutall_incidencias_preparacion (pedido_id, producto_id)
  WHERE estado IN ('pendiente_cliente','aceptada','rechazada');
CREATE INDEX IF NOT EXISTS frutall_incidencias_preparacion_pedido_idx
  ON public.frutall_incidencias_preparacion (pedido_id, creado_en DESC);

ALTER TABLE public.frutall_incidencias_preparacion ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.frutall_incidencias_preparacion
  ADD COLUMN IF NOT EXISTS decision_cliente boolean;
REVOKE ALL ON public.frutall_incidencias_preparacion FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.frutall_reportar_incidencia_preparacion(
  p_pedido_id uuid,
  p_producto_id uuid,
  p_tipo text,
  p_cantidad_propuesta numeric,
  p_producto_sustituto_id uuid,
  p_motivo text
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET row_security = off
AS $fn$
DECLARE
  v_rol text;
  v_usuario uuid;
  v_metodo text;
  v_pagado boolean;
  v_estado text;
  v_solicitada numeric;
  v_subtotal numeric;
  v_precio_original numeric;
  v_precio_propuesto numeric;
  v_subtotal_propuesto numeric;
  v_unidad_original text;
  v_unidad_sustituto text;
  v_incidencia_id uuid;
BEGIN
  v_rol := pg_catalog.lower(pg_catalog.btrim(public.frutall_rol_comercial()));
  IF v_rol NOT IN ('admin','superadmin','almacen') THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Solo almacén o administración puede registrar incidencias';
  END IF;
  IF p_pedido_id IS NULL OR p_producto_id IS NULL OR p_tipo IS NULL
     OR p_tipo NOT IN ('sin_stock','cantidad_distinta','sustitucion')
     OR p_cantidad_propuesta IS NULL OR p_cantidad_propuesta < 0
     OR length(btrim(COALESCE(p_motivo,''))) NOT BETWEEN 3 AND 500 THEN
    RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Datos de incidencia incompletos o inválidos';
  END IF;

  SELECT p.usuario_id, p.metodo_pago::text, p.pagado, p.estado::text
    INTO v_usuario, v_metodo, v_pagado, v_estado
  FROM public.pedidos p WHERE p.id=p_pedido_id FOR UPDATE;
  IF NOT FOUND OR NOT public.frutall_es_preparable(p_pedido_id,v_usuario,v_metodo,v_pagado,v_estado)
     OR v_estado <> 'preparando' THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='El pedido no está en preparación';
  END IF;

  SELECT pg_catalog.sum(l.cantidad::numeric), pg_catalog.sum(l.subtotal),
         pg_catalog.sum(l.subtotal)/NULLIF(pg_catalog.sum(l.cantidad::numeric),0), pr.unidad
    INTO v_solicitada, v_subtotal, v_precio_original, v_unidad_original
  FROM public.lineas_pedido l
  JOIN public.productos pr ON pr.id=l.producto_id
  WHERE l.pedido_id=p_pedido_id AND l.producto_id=p_producto_id
  GROUP BY pr.unidad;
  IF NOT FOUND OR v_solicitada IS NULL OR v_solicitada <= 0 THEN
    RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='El producto no pertenece al pedido';
  END IF;

  IF p_tipo='sin_stock' THEN
    IF p_cantidad_propuesta <> 0 OR p_producto_sustituto_id IS NOT NULL THEN
      RAISE EXCEPTION 'Para marcar falta total, la cantidad propuesta debe ser cero y no debe haber sustituto';
    END IF;
    v_precio_propuesto := 0;
    v_subtotal_propuesto := 0;
  ELSIF p_tipo='cantidad_distinta' THEN
    IF p_cantidad_propuesta <= 0 OR p_cantidad_propuesta = v_solicitada OR p_producto_sustituto_id IS NOT NULL THEN
      RAISE EXCEPTION 'La cantidad real debe ser positiva, distinta de la pedida y del mismo producto';
    END IF;
    v_precio_propuesto := v_precio_original;
    v_subtotal_propuesto := pg_catalog.round(p_cantidad_propuesta*v_precio_propuesto,2);
  ELSE
    IF p_producto_sustituto_id IS NULL OR p_producto_sustituto_id=p_producto_id OR p_cantidad_propuesta <= 0 THEN
      RAISE EXCEPTION 'La sustitución requiere otro artículo y una cantidad positiva';
    END IF;
    IF EXISTS (SELECT 1 FROM public.lineas_pedido l
      WHERE l.pedido_id=p_pedido_id AND l.producto_id=p_producto_sustituto_id) THEN
      RAISE EXCEPTION 'El artículo propuesto ya aparece en el pedido; elige otro sustituto';
    END IF;
    SELECT p.unidad INTO v_unidad_sustituto FROM public.productos p
    WHERE p.id=p_producto_sustituto_id AND p.disponible IS TRUE AND p.visible_catalogo IS TRUE
      AND p.precio > 0 AND p.stock >= p_cantidad_propuesta;
    IF NOT FOUND OR pg_catalog.lower(pg_catalog.btrim(COALESCE(v_unidad_original,'')))
      <> pg_catalog.lower(pg_catalog.btrim(COALESCE(v_unidad_sustituto,''))) THEN
      RAISE EXCEPTION 'El sustituto no está disponible, no tiene stock/precio o su unidad no coincide';
    END IF;
    SELECT public.frutall_precio_cliente(v_usuario,p.id,p.precio)
      INTO v_precio_propuesto FROM public.productos p WHERE p.id=p_producto_sustituto_id;
    v_subtotal_propuesto := pg_catalog.round(p_cantidad_propuesta*v_precio_propuesto,2);
  END IF;

  INSERT INTO public.frutall_incidencias_preparacion
    (pedido_id,producto_id,tipo,cantidad_solicitada,cantidad_propuesta,producto_sustituto_id,motivo,
     precio_unitario_original,precio_unitario_propuesto,subtotal_original,subtotal_propuesto,diferencia_estimada,creado_por)
  VALUES
    (p_pedido_id,p_producto_id,p_tipo,v_solicitada,p_cantidad_propuesta,p_producto_sustituto_id,btrim(p_motivo),
     v_precio_original,v_precio_propuesto,pg_catalog.round(v_subtotal,2),v_subtotal_propuesto,
     pg_catalog.round(v_subtotal_propuesto-v_subtotal,2),auth.uid())
  RETURNING id INTO v_incidencia_id;
  RETURN pg_catalog.jsonb_build_object(
    'id',v_incidencia_id,'estado','pendiente_cliente',
    'subtotal_original',pg_catalog.round(v_subtotal,2),
    'subtotal_propuesto',v_subtotal_propuesto,
    'diferencia_estimada',pg_catalog.round(v_subtotal_propuesto-v_subtotal,2)
  );
END;
$fn$;

CREATE OR REPLACE FUNCTION public.frutall_mis_incidencias_preparacion()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET row_security = off
AS $fn$
BEGIN
  IF public.frutall_rol_comercial() <> 'cliente' THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Solo el cliente titular puede consultar estas incidencias';
  END IF;
  RETURN COALESCE((SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'id',i.id,'pedido_id',i.pedido_id,'producto_id',i.producto_id,'producto',p.nombre,
    'tipo',i.tipo,'cantidad_solicitada',i.cantidad_solicitada,'cantidad_propuesta',i.cantidad_propuesta,
    'producto_sustituto_id',i.producto_sustituto_id,'producto_sustituto',ps.nombre,'motivo',i.motivo,
    'subtotal_original',i.subtotal_original,'subtotal_propuesto',i.subtotal_propuesto,
    'diferencia_estimada',i.diferencia_estimada,'estado',i.estado,'creado_en',i.creado_en,
    'resolucion',i.resolucion)
    ORDER BY i.creado_en DESC)
    FROM public.frutall_incidencias_preparacion i
    JOIN public.pedidos pe ON pe.id=i.pedido_id
    JOIN public.productos p ON p.id=i.producto_id
    LEFT JOIN public.productos ps ON ps.id=i.producto_sustituto_id
    WHERE pe.usuario_id=auth.uid()),'[]'::jsonb);
END;
$fn$;

CREATE OR REPLACE FUNCTION public.frutall_responder_incidencia_preparacion(p_incidencia_id uuid,p_aceptar boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET row_security = off
AS $fn$
DECLARE v_estado text; v_pedido_usuario uuid;
BEGIN
  IF public.frutall_rol_comercial() <> 'cliente' OR p_incidencia_id IS NULL OR p_aceptar IS NULL THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Respuesta no autorizada';
  END IF;
  SELECT pe.usuario_id INTO v_pedido_usuario
    FROM public.frutall_incidencias_preparacion i JOIN public.pedidos pe ON pe.id=i.pedido_id
    WHERE i.id=p_incidencia_id FOR UPDATE OF i;
  IF NOT FOUND OR v_pedido_usuario IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='La incidencia no pertenece a tu cuenta';
  END IF;
  UPDATE public.frutall_incidencias_preparacion
  SET estado=CASE WHEN p_aceptar THEN 'aceptada' ELSE 'rechazada' END,
      respondido_por=auth.uid(),respondido_en=now(),decision_cliente=p_aceptar
  WHERE id=p_incidencia_id AND estado='pendiente_cliente'
  RETURNING estado INTO v_estado;
  IF NOT FOUND THEN RAISE EXCEPTION 'La incidencia ya fue respondida'; END IF;
  RETURN pg_catalog.jsonb_build_object('id',p_incidencia_id,'estado',v_estado);
END;
$fn$;

CREATE OR REPLACE FUNCTION public.frutall_incidencias_preparacion_admin()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET row_security = off
AS $fn$
BEGIN
  IF pg_catalog.lower(pg_catalog.btrim(public.frutall_rol_comercial())) NOT IN ('admin','superadmin','almacen') THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Rol no autorizado';
  END IF;
  RETURN COALESCE((SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'id',i.id,'pedido_id',i.pedido_id,'cliente_id',pe.usuario_id,'producto_id',i.producto_id,
    'producto',p.nombre,'tipo',i.tipo,'cantidad_solicitada',i.cantidad_solicitada,
    'cantidad_propuesta',i.cantidad_propuesta,'producto_sustituto_id',i.producto_sustituto_id,
    'producto_sustituto',ps.nombre,'motivo',i.motivo,'subtotal_original',i.subtotal_original,
    'subtotal_propuesto',i.subtotal_propuesto,'diferencia_estimada',i.diferencia_estimada,
    'estado',i.estado,'creado_en',i.creado_en,'respondido_en',i.respondido_en,'resolucion',i.resolucion)
    ORDER BY i.creado_en DESC)
    FROM public.frutall_incidencias_preparacion i
    JOIN public.pedidos pe ON pe.id=i.pedido_id
    JOIN public.productos p ON p.id=i.producto_id
    LEFT JOIN public.productos ps ON ps.id=i.producto_sustituto_id
    WHERE i.estado IN ('pendiente_cliente','aceptada','rechazada')),'[]'::jsonb);
END;
$fn$;

CREATE OR REPLACE FUNCTION public.frutall_cerrar_incidencia_preparacion(p_incidencia_id uuid,p_resolucion text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET row_security = off
AS $fn$
DECLARE v_estado text;
BEGIN
  IF pg_catalog.lower(pg_catalog.btrim(public.frutall_rol_comercial())) NOT IN ('admin','superadmin','almacen')
     OR p_incidencia_id IS NULL OR length(btrim(COALESCE(p_resolucion,''))) NOT BETWEEN 3 AND 500 THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Resolución no autorizada o incompleta';
  END IF;
  UPDATE public.frutall_incidencias_preparacion
  SET estado='resuelta',resolucion=btrim(p_resolucion),cerrado_por=auth.uid(),cerrado_en=now()
  WHERE id=p_incidencia_id AND estado IN ('aceptada','rechazada')
  RETURNING estado INTO v_estado;
  IF NOT FOUND THEN RAISE EXCEPTION 'La incidencia debe estar aceptada o rechazada antes de cerrarla'; END IF;
  RETURN pg_catalog.jsonb_build_object('id',p_incidencia_id,'estado',v_estado);
END;
$fn$;

REVOKE ALL ON FUNCTION public.frutall_reportar_incidencia_preparacion(uuid,uuid,text,numeric,uuid,text),
  public.frutall_mis_incidencias_preparacion(),
  public.frutall_responder_incidencia_preparacion(uuid,boolean),
  public.frutall_incidencias_preparacion_admin(),
  public.frutall_cerrar_incidencia_preparacion(uuid,text)
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.frutall_reportar_incidencia_preparacion(uuid,uuid,text,numeric,uuid,text),
  public.frutall_mis_incidencias_preparacion(),
  public.frutall_responder_incidencia_preparacion(uuid,boolean),
  public.frutall_incidencias_preparacion_admin(),
  public.frutall_cerrar_incidencia_preparacion(uuid,text) TO authenticated;

COMMIT;
-- La vista de preparación usa la propuesta aceptada (peso o sustituto) y bloquea
-- las líneas con una decisión aún pendiente o rechazada.
CREATE OR REPLACE FUNCTION public.frutall_picking_detalle_autorizado()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET row_security = off
AS $fn$
BEGIN
  IF pg_catalog.lower(pg_catalog.btrim(public.frutall_rol_comercial())) NOT IN ('admin','superadmin','almacen') THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Rol no autorizado';
  END IF;
  RETURN COALESCE((
    WITH lineas AS (
      SELECT p.id AS pedido_id,l.producto_id,
        pg_catalog.min(l.nombre_producto) AS nombre_original,
        pg_catalog.sum(l.cantidad::numeric) AS cantidad_original
      FROM public.pedidos p JOIN public.lineas_pedido l ON l.pedido_id=p.id
      WHERE public.frutall_es_preparable(p.id,p.usuario_id,p.metodo_pago::text,p.pagado,p.estado::text)
      GROUP BY p.id,l.producto_id
    ), incidencia AS (
      SELECT DISTINCT ON (i.pedido_id,i.producto_id) i.*
      FROM public.frutall_incidencias_preparacion i
      JOIN lineas l ON l.pedido_id=i.pedido_id AND l.producto_id=i.producto_id
      WHERE i.estado IN ('pendiente_cliente','aceptada','rechazada')
        OR (i.estado='resuelta' AND i.decision_cliente IS TRUE)
      ORDER BY i.pedido_id,i.producto_id,i.creado_en DESC
    ), efectiva AS (
      SELECT l.pedido_id,l.producto_id AS producto_original_id,
        CASE WHEN i.decision_cliente IS TRUE AND i.tipo='sustitucion'
          THEN i.producto_sustituto_id ELSE l.producto_id END AS producto_id,
        CASE WHEN i.decision_cliente IS TRUE THEN i.cantidad_propuesta ELSE l.cantidad_original END AS cantidad,
        l.nombre_original,i.id AS incidencia_id,i.tipo AS incidencia_tipo,
        i.estado AS incidencia_estado,i.motivo AS incidencia_motivo,
        i.cantidad_propuesta,i.producto_sustituto_id,
        (i.estado IN ('pendiente_cliente','rechazada')) AS bloqueado
      FROM lineas l LEFT JOIN incidencia i ON i.pedido_id=l.pedido_id AND i.producto_id=l.producto_id
      WHERE NOT (i.decision_cliente IS TRUE AND i.tipo='sin_stock')
    )
    SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'pedido_id',e.pedido_id,'producto_id',e.producto_id,
      'producto_original_id',e.producto_original_id,'nombre',p.nombre,
      'nombre_original',e.nombre_original,'cantidad',e.cantidad,
      'preparado',COALESCE(pi.preparado,false),'preparado_at',pi.preparado_at,
      'incidencia_id',e.incidencia_id,'incidencia_tipo',e.incidencia_tipo,
      'incidencia_estado',e.incidencia_estado,'incidencia_motivo',e.incidencia_motivo,
      'bloqueado',COALESCE(e.bloqueado,false))
      ORDER BY p.nombre,e.pedido_id,e.producto_id)
    FROM efectiva e JOIN public.productos p ON p.id=e.producto_id
    LEFT JOIN public.picking_items pi ON pi.pedido_id=e.pedido_id AND pi.producto_id=e.producto_id
    WHERE e.cantidad > 0
  ),'[]'::jsonb);
END;
$fn$;

CREATE OR REPLACE FUNCTION public.frutall_guardar_picking_item(
  p_pedido_id uuid,p_producto_id uuid,p_preparado boolean
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET row_security = off
AS $fn$
DECLARE
  v_rol text; v_usuario_id uuid; v_metodo_pago text; v_pagado boolean; v_estado text;
  v_preparado_at timestamptz; v_incidencia record; v_producto_original uuid;
BEGIN
  v_rol:=pg_catalog.lower(pg_catalog.btrim(public.frutall_rol_comercial()));
  IF v_rol NOT IN ('admin','superadmin','almacen') THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Rol no autorizado';
  END IF;
  IF p_pedido_id IS NULL OR p_producto_id IS NULL OR p_preparado IS NULL THEN
    RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Faltan datos de picking';
  END IF;
  SELECT p.usuario_id,p.metodo_pago::text,p.pagado,p.estado::text
    INTO v_usuario_id,v_metodo_pago,v_pagado,v_estado
  FROM public.pedidos p WHERE p.id=p_pedido_id FOR UPDATE;
  IF NOT FOUND OR NOT public.frutall_es_preparable(p_pedido_id,v_usuario_id,v_metodo_pago,v_pagado,v_estado)
    OR v_estado<>'preparando' THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='El pedido ya no está autorizado para preparación';
  END IF;

  SELECT i.* INTO v_incidencia FROM public.frutall_incidencias_preparacion i
  WHERE i.pedido_id=p_pedido_id
    AND (i.estado IN ('pendiente_cliente','aceptada','rechazada')
      OR (i.estado='resuelta' AND i.decision_cliente IS TRUE))
    AND (i.producto_id=p_producto_id OR i.producto_sustituto_id=p_producto_id)
  ORDER BY i.creado_en DESC LIMIT 1;
  IF FOUND THEN
    v_producto_original:=v_incidencia.producto_id;
    IF v_incidencia.estado IN ('pendiente_cliente','rechazada') THEN
      RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='La incidencia debe ser aceptada por el cliente antes de continuar';
    END IF;
    IF v_incidencia.tipo='sin_stock' THEN
      RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='El cliente aceptó retirar esta línea; no debe prepararse';
    END IF;
    IF v_incidencia.tipo='sustitucion' AND p_producto_id IS DISTINCT FROM v_incidencia.producto_sustituto_id THEN
      RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Debe prepararse el sustituto aceptado';
    END IF;
  ELSE
    v_producto_original:=p_producto_id;
    IF NOT EXISTS (SELECT 1 FROM public.lineas_pedido l WHERE l.pedido_id=p_pedido_id AND l.producto_id=p_producto_id) THEN
      RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='El producto no pertenece a ese pedido';
    END IF;
  END IF;

  v_preparado_at:=CASE WHEN p_preparado THEN pg_catalog.now() ELSE NULL END;
  INSERT INTO public.picking_items AS pi(pedido_id,producto_id,preparado,preparado_at)
  VALUES(p_pedido_id,p_producto_id,p_preparado,v_preparado_at)
  ON CONFLICT(pedido_id,producto_id) DO UPDATE SET preparado=EXCLUDED.preparado,
    preparado_at=CASE WHEN EXCLUDED.preparado THEN COALESCE(pi.preparado_at,EXCLUDED.preparado_at) ELSE NULL END
  RETURNING pi.preparado_at INTO v_preparado_at;
  RETURN pg_catalog.jsonb_build_object('pedido_id',p_pedido_id,'producto_id',p_producto_id,
    'producto_original_id',v_producto_original,'preparado',p_preparado,'preparado_at',v_preparado_at);
END;
$fn$;

REVOKE ALL ON FUNCTION public.frutall_picking_detalle_autorizado(),
  public.frutall_guardar_picking_item(uuid,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.frutall_picking_detalle_autorizado(),
  public.frutall_guardar_picking_item(uuid,uuid,boolean) TO authenticated;
