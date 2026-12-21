-- Connect: conversación privada y avisos internos por solicitud.
BEGIN;
DO $pre$
BEGIN
 IF to_regclass('public.h360_solicitudes_compra') IS NULL OR to_regclass('public.h360_productores') IS NULL
 OR to_regclass('public.h360_almacenes_connect') IS NULL THEN
  RAISE EXCEPTION 'Faltan las tablas de compras Connect';
 END IF;
END $pre$;
CREATE TABLE IF NOT EXISTS public.h360_chat_connect (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 solicitud_id uuid NOT NULL REFERENCES public.h360_solicitudes_compra(id) ON DELETE CASCADE,
 autor_id uuid NOT NULL REFERENCES auth.users(id),
 texto text NOT NULL CHECK(char_length(btrim(texto)) BETWEEN 1 AND 2000),
 creado_en timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS h360_chat_connect_solicitud ON public.h360_chat_connect(solicitud_id,id);
CREATE TABLE IF NOT EXISTS public.h360_avisos_connect (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 usuario_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 solicitud_id uuid NOT NULL REFERENCES public.h360_solicitudes_compra(id) ON DELETE CASCADE,
 tipo text NOT NULL CHECK(tipo IN ('solicitud','confirmada','rechazada','cancelada','mensaje')),
 creado_en timestamptz NOT NULL DEFAULT now(),
 leido_en timestamptz
);
CREATE INDEX IF NOT EXISTS h360_avisos_connect_usuario ON public.h360_avisos_connect(usuario_id,id DESC);
ALTER TABLE public.h360_chat_connect ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.h360_avisos_connect ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.h360_chat_connect,public.h360_avisos_connect FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.h360_chat_connect,public.h360_avisos_connect TO service_role;
GRANT USAGE,SELECT ON SEQUENCE public.h360_chat_connect_id_seq,public.h360_avisos_connect_id_seq TO service_role;

CREATE OR REPLACE FUNCTION public.h360_puede_chatear(p_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' SET row_security=off AS $fn$
 SELECT auth.uid() IS NOT NULL AND coalesce(auth.role(),'')='authenticated' AND EXISTS(
 SELECT 1 FROM public.h360_solicitudes_compra s WHERE s.id=p_id AND (
 (s.productor_id=auth.uid() AND EXISTS(SELECT 1 FROM public.h360_productores p WHERE p.usuario_id=auth.uid() AND p.estado='aprobado'))
 OR (s.comprador_id=auth.uid() AND EXISTS(SELECT 1 FROM public.h360_almacenes_connect a WHERE a.usuario_id=auth.uid() AND a.estado='aprobado'))
 ));
$fn$;
CREATE OR REPLACE FUNCTION public.h360_chat_leer(p_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $fn$
BEGIN
 IF NOT public.h360_puede_chatear(p_id) THEN RAISE EXCEPTION 'Sin permiso' USING ERRCODE='42501'; END IF;
 RETURN (SELECT coalesce(jsonb_agg(to_jsonb(m) ORDER BY m.id),'[]'::jsonb) FROM (
 SELECT id,autor_id,texto,creado_en FROM public.h360_chat_connect WHERE solicitud_id=p_id ORDER BY id DESC LIMIT 200
 ) m);
END $fn$;
CREATE OR REPLACE FUNCTION public.h360_chat_enviar(p_id uuid,p_texto text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $fn$
DECLARE destinatario uuid;
BEGIN
 IF NOT public.h360_puede_chatear(p_id) THEN RAISE EXCEPTION 'Sin permiso' USING ERRCODE='42501'; END IF;
 IF p_texto IS NULL OR char_length(btrim(p_texto)) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Mensaje inválido'; END IF;
 SELECT CASE WHEN productor_id=auth.uid() THEN comprador_id ELSE productor_id END INTO destinatario
 FROM public.h360_solicitudes_compra WHERE id=p_id;
 INSERT INTO public.h360_chat_connect(solicitud_id,autor_id,texto) VALUES(p_id,auth.uid(),btrim(p_texto));
 INSERT INTO public.h360_avisos_connect(usuario_id,solicitud_id,tipo) VALUES(destinatario,p_id,'mensaje');
END $fn$;
CREATE OR REPLACE FUNCTION public.h360_avisar_solicitud_connect()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $fn$
BEGIN
 IF TG_OP='INSERT' THEN
  INSERT INTO public.h360_avisos_connect(usuario_id,solicitud_id,tipo) VALUES(NEW.productor_id,NEW.id,'solicitud');
 ELSIF NEW.estado IS DISTINCT FROM OLD.estado AND NEW.estado IN ('confirmada','rechazada','cancelada') THEN
  INSERT INTO public.h360_avisos_connect(usuario_id,solicitud_id,tipo)
  VALUES(CASE WHEN NEW.estado='cancelada' THEN NEW.productor_id ELSE NEW.comprador_id END,NEW.id,NEW.estado);
 END IF;
 RETURN NEW;
END $fn$;
DROP TRIGGER IF EXISTS h360_avisar_solicitud ON public.h360_solicitudes_compra;
CREATE TRIGGER h360_avisar_solicitud AFTER INSERT OR UPDATE OF estado ON public.h360_solicitudes_compra
FOR EACH ROW EXECUTE FUNCTION public.h360_avisar_solicitud_connect();
CREATE OR REPLACE FUNCTION public.h360_avisos_connect_mios()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $fn$
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.role(),'')<>'authenticated' THEN RAISE EXCEPTION 'Sin sesión' USING ERRCODE='42501'; END IF;
 RETURN (SELECT coalesce(jsonb_agg(to_jsonb(a) ORDER BY a.id DESC),'[]'::jsonb) FROM (
 SELECT id,solicitud_id,tipo,creado_en,leido_en FROM public.h360_avisos_connect
 WHERE usuario_id=auth.uid() ORDER BY id DESC LIMIT 100
 ) a);
END $fn$;
CREATE OR REPLACE FUNCTION public.h360_avisos_connect_leer(p_ids bigint[])
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $fn$
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.role(),'')<>'authenticated' THEN RAISE EXCEPTION 'Sin sesión' USING ERRCODE='42501'; END IF;
 UPDATE public.h360_avisos_connect SET leido_en=coalesce(leido_en,now()) WHERE usuario_id=auth.uid() AND id=ANY(p_ids);
END $fn$;
REVOKE ALL ON FUNCTION public.h360_puede_chatear(uuid),public.h360_chat_leer(uuid),public.h360_chat_enviar(uuid,text),
 public.h360_avisar_solicitud_connect(),public.h360_avisos_connect_mios(),public.h360_avisos_connect_leer(bigint[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.h360_chat_leer(uuid),public.h360_chat_enviar(uuid,text),
 public.h360_avisos_connect_mios(),public.h360_avisos_connect_leer(bigint[]) TO authenticated;
COMMIT;

