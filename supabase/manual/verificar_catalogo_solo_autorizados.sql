-- Comprobación de configuración tras instalar catalogo_solo_clientes_autorizados.sql.
-- Ejecutar desde Supabase SQL Editor con rol administrador.
SELECT
  pg_catalog.has_table_privilege('anon', 'public.productos', 'SELECT') AS anon_lee_productos_tabla,
  pg_catalog.has_any_column_privilege('anon', 'public.productos', 'SELECT') AS anon_lee_columnas_producto,
  pg_catalog.has_table_privilege('anon', 'public.ofertas_home', 'SELECT') AS anon_lee_ofertas_tabla,
  pg_catalog.has_any_column_privilege('anon', 'public.ofertas_home', 'SELECT') AS anon_lee_columnas_oferta,
  pg_catalog.to_regprocedure('public.frutall_puede_ver_catalogo()') IS NOT NULL AS funcion_de_autorizacion_instalada,
  pg_catalog.to_regprocedure('public.frutall_mis_precios()') IS NOT NULL AS funcion_precios_instalada;

SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual
FROM pg_catalog.pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('productos', 'ofertas_home')
ORDER BY tablename, policyname;
