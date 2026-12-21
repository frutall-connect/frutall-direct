-- Cola Web Push para avisos internos de Connect.
BEGIN;
DO $pre$
BEGIN
 IF to_regclass('public.h360_avisos_connect') IS NULL THEN RAISE EXCEPTION 'Instala primero connect_chat_avisos.sql'; END IF;
END $pre$;
CREATE TABLE IF NOT EXISTS public.h360_push_suscripciones (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 usuario_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 endpoint text NOT NULL UNIQUE,
 p256dh text NOT NULL,
 auth text NOT NULL,
 creado_en timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.h360_push_envios (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 aviso_id bigint NOT NULL REFERENCES public.h360_avisos_connect(id) ON DELETE CASCADE,
 suscripcion_id uuid NOT NULL REFERENCES public.h360_push_suscripciones(id) ON DELETE CASCADE,
 intentos integer NOT NULL DEFAULT 0,
 disponible_en timestamptz NOT NULL DEFAULT now(),
 enviado_en timestamptz,
 bloqueo uuid,
 UNIQUE(aviso_id,suscripcion_id)
);
ALTER TABLE public.h360_push_suscripciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.h360_push_envios ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.h360_push_suscripciones,public.h360_push_envios FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.h360_push_suscripciones,public.h360_push_envios TO service_role;
GRANT USAGE,SELECT ON SEQUENCE public.h360_push_envios_id_seq TO service_role;
CREATE OR REPLACE FUNCTION public.h360_encolar_push_connect()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $fn$
BEGIN
 INSERT INTO public.h360_push_envios(aviso_id,suscripcion_id)
 SELECT NEW.id,id FROM public.h360_push_suscripciones WHERE usuario_id=NEW.usuario_id
 ON CONFLICT DO NOTHING;
 RETURN NEW;
END $fn$;
DROP TRIGGER IF EXISTS h360_encolar_push ON public.h360_avisos_connect;
CREATE TRIGGER h360_encolar_push AFTER INSERT ON public.h360_avisos_connect
FOR EACH ROW EXECUTE FUNCTION public.h360_encolar_push_connect();
CREATE OR REPLACE FUNCTION public.h360_reservar_push(p_token uuid)
RETURNS TABLE(id bigint,suscripcion_id uuid,endpoint text,p256dh text,auth text)
LANGUAGE sql SECURITY DEFINER SET search_path='' SET row_security=off AS $fn$
 WITH candidatos AS (
  SELECT e.id FROM public.h360_push_envios e WHERE e.enviado_en IS NULL AND e.intentos<8 AND e.disponible_en<=now()
  ORDER BY e.id LIMIT 40 FOR UPDATE SKIP LOCKED
 ), tomados AS (
  UPDATE public.h360_push_envios e SET bloqueo=p_token,intentos=e.intentos+1,disponible_en=now()+interval '5 minutes'
  FROM candidatos c WHERE e.id=c.id RETURNING e.id,e.suscripcion_id
 )
 SELECT t.id,t.suscripcion_id,s.endpoint,s.p256dh,s.auth FROM tomados t
 JOIN public.h360_push_suscripciones s ON s.id=t.suscripcion_id;
$fn$;
REVOKE ALL ON FUNCTION public.h360_encolar_push_connect(),public.h360_reservar_push(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.h360_reservar_push(uuid) TO service_role;
COMMIT;
