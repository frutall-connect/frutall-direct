-- Revierte solo los cambios del lote DEMO, restaurando los valores originales
-- de productos que ya existían y eliminando ofertas/ubicaciones DEMO.
BEGIN;

DO $claims$
DECLARE v_admin_id uuid;
BEGIN
  SELECT p.id INTO v_admin_id FROM public.perfiles p
  WHERE lower(btrim(p.rol::text))='superadmin' ORDER BY p.id LIMIT 1;
  IF v_admin_id IS NULL THEN RAISE EXCEPTION 'No existe un perfil superadmin; no se ha restaurado nada.'; END IF;
  PERFORM set_config('request.jwt.claim.role','authenticated',true);
  PERFORM set_config('request.jwt.claim.sub',v_admin_id::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',v_admin_id::text)::text,true);
  IF public.frutall_rol_comercial()<>'superadmin' THEN
    RAISE EXCEPTION 'No se pudo validar el superadmin; no se ha restaurado nada.';
  END IF;
END;
$claims$;

DO $restore$
DECLARE r record; v_total integer;
BEGIN
  IF to_regclass('public.frutall_demo_productos_respaldo') IS NULL
     OR to_regclass('public.frutall_demo_ofertas_respaldo') IS NULL THEN
    RAISE EXCEPTION 'No se encontró el respaldo DEMO; no se ha modificado nada.';
  END IF;

  SELECT count(*) INTO v_total FROM public.frutall_demo_productos_respaldo;
  IF v_total=0 THEN RAISE EXCEPTION 'No hay productos DEMO que restaurar.'; END IF;

  IF EXISTS (SELECT 1 FROM public.lineas_pedido l
    WHERE l.producto_id IN (SELECT producto_id FROM public.frutall_demo_productos_respaldo))
     OR EXISTS (SELECT 1 FROM public.picking_items pi
    WHERE pi.producto_id IN (SELECT producto_id FROM public.frutall_demo_productos_respaldo)) THEN
    RAISE EXCEPTION 'Hay pedidos o picking que usan artículos DEMO. Elimina esos pedidos de prueba antes de restaurar los productos.';
  END IF;

  DELETE FROM public.ofertas_home o
  WHERE o.id::text IN (SELECT oferta_id FROM public.frutall_demo_ofertas_respaldo);

  FOR r IN SELECT * FROM public.frutall_demo_productos_respaldo LOOP
    IF r.es_nuevo THEN
      DELETE FROM public.productos WHERE id=r.producto_id;
    ELSE
      UPDATE public.productos p SET
        descripcion=r.valores_originales->>'descripcion',
        precio=(r.valores_originales->>'precio')::numeric,
        stock=(r.valores_originales->>'stock')::numeric,
        unidad=r.valores_originales->>'unidad',
        categoria=r.valores_originales->>'categoria',
        categoria_id=nullif(r.valores_originales->>'categoria_id','')::uuid,
        imagen=r.valores_originales->>'imagen',
        imagen_url=r.valores_originales->>'imagen_url',
        ubicacion_id=nullif(r.valores_originales->>'ubicacion_id','')::bigint,
        imagen_credito=r.valores_originales->>'imagen_credito',
        imagen_licencia=r.valores_originales->>'imagen_licencia',
        imagen_licencia_url=r.valores_originales->>'imagen_licencia_url',
        imagen_fuente_url=r.valores_originales->>'imagen_fuente_url',
        disponible=nullif(r.valores_originales->>'disponible','')::boolean,
        visible_catalogo=nullif(r.valores_originales->>'visible_catalogo','')::boolean,
        es_de_temporada=nullif(r.valores_originales->>'es_de_temporada','')::boolean
      WHERE p.id=r.producto_id;
    END IF;
  END LOOP;

  DELETE FROM public.ubicaciones u
  WHERE u.codigo LIKE 'DEMO-%'
    AND u.tipo IN ('Cámara de fruta','Cámara de verdura','Cámara de tubérculos','Cámara tropical','Cámara de setas')
    AND NOT EXISTS (SELECT 1 FROM public.productos p WHERE p.ubicacion_id=u.id);

  DROP TABLE public.frutall_demo_ofertas_respaldo;
  DROP TABLE public.frutall_demo_productos_respaldo;
END;
$restore$;

SELECT set_config('request.jwt.claim.role','',true);
SELECT set_config('request.jwt.claim.sub','',true);
SELECT set_config('request.jwt.claims','{}',true);
COMMIT;
