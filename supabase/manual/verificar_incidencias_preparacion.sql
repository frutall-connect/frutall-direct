-- Verificación de instalación de incidencias de preparación.
SELECT
  to_regclass('public.frutall_incidencias_preparacion') IS NOT NULL AS tabla_instalada,
  NOT has_table_privilege('anon','public.frutall_incidencias_preparacion','SELECT') AS anon_bloqueado,
  NOT has_table_privilege('authenticated','public.frutall_incidencias_preparacion','SELECT') AS lectura_directa_bloqueada,
  to_regprocedure('public.frutall_reportar_incidencia_preparacion(uuid,uuid,text,numeric,uuid,text)') IS NOT NULL AS rpc_reportar_instalada,
  to_regprocedure('public.frutall_mis_incidencias_preparacion()') IS NOT NULL AS rpc_cliente_instalada,
  to_regprocedure('public.frutall_responder_incidencia_preparacion(uuid,boolean)') IS NOT NULL AS rpc_responder_instalada,
  to_regprocedure('public.frutall_incidencias_preparacion_admin()') IS NOT NULL AS rpc_almacen_instalada,
  to_regprocedure('public.frutall_cerrar_incidencia_preparacion(uuid,text)') IS NOT NULL AS rpc_cerrar_instalada,
  to_regprocedure('public.frutall_picking_detalle_autorizado()') IS NOT NULL AS picking_actualizado,
  to_regprocedure('public.frutall_guardar_picking_item(uuid,uuid,boolean)') IS NOT NULL AS guardar_picking_actualizado;

SELECT c.relrowsecurity AS rls_habilitado, c.relforcerowsecurity AS rls_forzado
FROM pg_catalog.pg_class c
WHERE c.oid='public.frutall_incidencias_preparacion'::regclass;
