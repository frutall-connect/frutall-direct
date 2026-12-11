-- Revierte únicamente los 10 productos y ubicaciones DEMO creados por
-- productos_prueba_demo.sql. No borra productos, pedidos ni ubicaciones reales.
BEGIN;

DO $claims$
DECLARE v_admin_id uuid;
BEGIN
  SELECT p.id INTO v_admin_id
  FROM public.perfiles p
  WHERE lower(btrim(p.rol::text))='superadmin'
  ORDER BY p.id LIMIT 1;
  IF v_admin_id IS NULL THEN
    RAISE EXCEPTION 'No existe un perfil superadmin; no se ha borrado nada.';
  END IF;
  PERFORM set_config('request.jwt.claim.role','authenticated',true);
  PERFORM set_config('request.jwt.claim.sub',v_admin_id::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',v_admin_id::text)::text,true);
  IF public.frutall_rol_comercial()<>'superadmin' THEN
    RAISE EXCEPTION 'No se pudo validar el superadmin; no se ha borrado nada.';
  END IF;
END;
$claims$;

DO $references$
DECLARE v_ids uuid[] := ARRAY[
 'd0000000-0000-4000-8000-000000000001'::uuid,
 'd0000000-0000-4000-8000-000000000002'::uuid,
 'd0000000-0000-4000-8000-000000000003'::uuid,
 'd0000000-0000-4000-8000-000000000004'::uuid,
 'd0000000-0000-4000-8000-000000000005'::uuid,
 'd0000000-0000-4000-8000-000000000006'::uuid,
 'd0000000-0000-4000-8000-000000000007'::uuid,
 'd0000000-0000-4000-8000-000000000008'::uuid,
 'd0000000-0000-4000-8000-000000000009'::uuid,
 'd0000000-0000-4000-8000-000000000010'::uuid
];
BEGIN
  IF EXISTS (SELECT 1 FROM public.lineas_pedido WHERE producto_id=ANY(v_ids))
     OR EXISTS (SELECT 1 FROM public.frutall_precios_exactos_cliente WHERE producto_id=ANY(v_ids))
     OR EXISTS (SELECT 1 FROM public.picking_items WHERE producto_id=ANY(v_ids)) THEN
    RAISE EXCEPTION 'Algún producto DEMO ya está referenciado por pedidos, precios o picking. No se ha borrado nada; revisa esas relaciones primero.';
  END IF;

  DELETE FROM public.ofertas_home WHERE producto_id=ANY(v_ids);
  DELETE FROM public.productos WHERE id=ANY(v_ids);
  DELETE FROM public.ubicaciones u
  WHERE u.codigo LIKE 'DEMO-%'
    AND u.tipo IN ('Cámara de fruta','Cámara de verdura','Cámara de tubérculos','Cámara tropical','Cámara de setas')
    AND NOT EXISTS (SELECT 1 FROM public.productos p WHERE p.ubicacion_id=u.id);
END;
$references$;

SELECT set_config('request.jwt.claim.role','',true);
SELECT set_config('request.jwt.claim.sub','',true);
SELECT set_config('request.jwt.claims','{}',true);
COMMIT;
