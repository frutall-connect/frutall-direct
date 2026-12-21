-- Ejecutar después de historial_seguridad.sql. Requiere pg_cron habilitado.
-- Retención inicial propuesta de 90 días. Ajustar tras documentar la necesidad.
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
SELECT cron.schedule('h360_purgar_historial_seguridad','17 3 * * *',
  $job$DELETE FROM public.h360_historial_seguridad WHERE creado_en < now() - interval '90 days'$job$);
