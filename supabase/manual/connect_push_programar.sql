-- Requiere pg_cron, pg_net y dos secretos de Vault configurados previamente.
-- h360_push_url = https://hortofrut360.vercel.app/api/connect/push/procesar
-- h360_push_cron_secret = mismo valor que CRON_SECRET en Vercel
BEGIN;
DO $pre$
BEGIN
 IF to_regnamespace('cron') IS NULL OR to_regnamespace('net') IS NULL OR to_regnamespace('vault') IS NULL THEN
  RAISE EXCEPTION 'Activa pg_cron, pg_net y Vault antes de programar';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM vault.decrypted_secrets WHERE name='h360_push_url' AND decrypted_secret LIKE 'https://%/api/connect/push/procesar')
 OR NOT EXISTS(SELECT 1 FROM vault.decrypted_secrets WHERE name='h360_push_cron_secret' AND length(decrypted_secret)>=16) THEN
  RAISE EXCEPTION 'Faltan secretos válidos de Connect en Vault';
 END IF;
END $pre$;
SELECT cron.schedule('h360_connect_push','* * * * *',$job$
 SELECT net.http_get(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='h360_push_url' LIMIT 1),
  headers := jsonb_build_object('Authorization','Bearer '||(SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='h360_push_cron_secret' LIMIT 1)),
  timeout_milliseconds := 55000
 );
$job$);
COMMIT;
