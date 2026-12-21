-- Hortofrut360 Connect: promociones flash sobre producciones existentes.
-- No modifica precios, pedidos ni ofertas existentes.
BEGIN;
DO $pre$
BEGIN
 IF to_regclass('public.h360_ofertas_origen') IS NULL OR to_regclass('public.h360_solicitudes_compra') IS NULL
 OR to_regprocedure('public.h360_listar_ofertas(boolean)') IS NULL THEN
  RAISE EXCEPTION 'Instala primero las fases de Connect y compras';
 END IF;
END $pre$;
CREATE TABLE IF NOT EXISTS public.h360_flash (
 oferta_id uuid PRIMARY KEY REFERENCES public.h360_ofertas_origen(id) ON DELETE CASCADE,
 fin_at timestamptz NOT NULL
);
ALTER TABLE public.h360_flash ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.h360_flash FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.h360_flash TO service_role;

CREATE OR REPLACE FUNCTION public.h360_configurar_flash(p_oferta uuid,p_fin timestamptz)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $fn$
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.role(),'')<>'authenticated'
 OR NOT EXISTS(SELECT 1 FROM public.h360_productores WHERE usuario_id=auth.uid() AND estado='aprobado')
 OR EXISTS(SELECT 1 FROM public.h360_almacenes_connect WHERE usuario_id=auth.uid() AND estado<>'suspendido')
 THEN RAISE EXCEPTION 'Sin permiso de productor' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.h360_ofertas_origen WHERE id=p_oferta AND productor_id=auth.uid() AND estado='publicada' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Producción no disponible' USING ERRCODE='42501'; END IF;
 IF p_fin IS NULL THEN
  DELETE FROM public.h360_flash WHERE oferta_id=p_oferta;
 ELSE
  IF p_fin<=clock_timestamp() OR p_fin>clock_timestamp()+interval '30 days' THEN
   RAISE EXCEPTION 'La fecha debe estar en los próximos 30 días';
  END IF;
  INSERT INTO public.h360_flash(oferta_id,fin_at) VALUES(p_oferta,p_fin)
  ON CONFLICT(oferta_id) DO UPDATE SET fin_at=excluded.fin_at;
 END IF;
END $fn$;

CREATE OR REPLACE FUNCTION public.h360_fechas_flash(p_propias boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $fn$
DECLARE resultado jsonb;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.role(),'')<>'authenticated' THEN
  RAISE EXCEPTION 'Sin sesión' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_object_agg(f.oferta_id::text,f.fin_at),'{}'::jsonb) INTO resultado
 FROM public.h360_flash f
 JOIN public.h360_listar_ofertas(p_propias) o ON o.id=f.oferta_id;
 RETURN resultado;
END $fn$;

-- Bloquea nuevas solicitudes y confirmaciones tras el vencimiento.
-- Se bloquea la fila de oferta para serializar con la configuración flash.
CREATE OR REPLACE FUNCTION public.h360_guardar_vigencia_flash()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $fn$
DECLARE limite timestamptz;
BEGIN
 IF TG_OP='UPDATE' AND NEW.estado IS NOT DISTINCT FROM OLD.estado THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' AND NEW.estado<>'confirmada' THEN RETURN NEW; END IF;
 PERFORM 1 FROM public.h360_ofertas_origen WHERE id=NEW.oferta_id FOR UPDATE;
 SELECT fin_at INTO limite FROM public.h360_flash WHERE oferta_id=NEW.oferta_id;
 IF limite IS NOT NULL AND limite<=clock_timestamp() THEN
  RAISE EXCEPTION 'La oferta flash ha caducado';
 END IF;
 RETURN NEW;
END $fn$;
DROP TRIGGER IF EXISTS h360_vigencia_flash ON public.h360_solicitudes_compra;
CREATE TRIGGER h360_vigencia_flash BEFORE INSERT OR UPDATE OF estado ON public.h360_solicitudes_compra
 FOR EACH ROW EXECUTE FUNCTION public.h360_guardar_vigencia_flash();
REVOKE ALL ON FUNCTION public.h360_configurar_flash(uuid,timestamptz),public.h360_fechas_flash(boolean),public.h360_guardar_vigencia_flash() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.h360_configurar_flash(uuid,timestamptz),public.h360_fechas_flash(boolean) TO authenticated;
COMMIT;
