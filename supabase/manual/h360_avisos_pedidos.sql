-- Avisos de pedidos Direct y compras confirmadas Connect.
BEGIN;
CREATE TABLE IF NOT EXISTS public.h360_avisos_pedidos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 origen text NOT NULL CHECK(origen IN ('direct','connect')),
 referencia uuid NOT NULL,
 creado_en timestamptz NOT NULL DEFAULT now(),
 email_enviado_en timestamptz,
 email_id text,
 intentos integer NOT NULL DEFAULT 0,
 ultimo_intento timestamptz,
 bloqueado_hasta timestamptz,
 token uuid,
 leido_en timestamptz,
 UNIQUE(origen,referencia)
);
ALTER TABLE public.h360_avisos_pedidos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.h360_avisos_pedidos FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.h360_avisos_pedidos TO service_role;
CREATE OR REPLACE FUNCTION public.h360_registrar_aviso_pedido()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $$
BEGIN
 IF TG_TABLE_NAME='pedidos' THEN
  INSERT INTO public.h360_avisos_pedidos(origen,referencia) VALUES('direct',NEW.id) ON CONFLICT DO NOTHING;
 ELSE
  IF NEW.estado='confirmada' THEN
   INSERT INTO public.h360_avisos_pedidos(origen,referencia) VALUES('connect',NEW.id) ON CONFLICT DO NOTHING;
  END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.h360_registrar_aviso_pedido() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS h360_aviso_direct ON public.pedidos;
CREATE TRIGGER h360_aviso_direct AFTER INSERT ON public.pedidos FOR EACH ROW EXECUTE FUNCTION public.h360_registrar_aviso_pedido();
DROP TRIGGER IF EXISTS h360_aviso_connect ON public.h360_solicitudes_compra;
CREATE TRIGGER h360_aviso_connect AFTER INSERT OR UPDATE OF estado ON public.h360_solicitudes_compra
 FOR EACH ROW EXECUTE FUNCTION public.h360_registrar_aviso_pedido();
CREATE OR REPLACE FUNCTION public.h360_avisos_admin()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' SET row_security=off AS $$
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.role(),'')<>'authenticated'
 OR NOT EXISTS(SELECT 1 FROM public.perfiles WHERE id=auth.uid() AND lower(btrim(rol::text)) IN ('admin','superadmin'))
 THEN RAISE EXCEPTION 'Sin permiso' USING ERRCODE='42501'; END IF;
 RETURN (SELECT coalesce(jsonb_agg(to_jsonb(a) ORDER BY a.creado_en DESC),'[]'::jsonb)
 FROM (SELECT id,origen,referencia,creado_en,email_enviado_en,leido_en FROM public.h360_avisos_pedidos ORDER BY creado_en DESC LIMIT 100) a);
END $$;
CREATE OR REPLACE FUNCTION public.h360_leer_aviso(p_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $$
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.role(),'')<>'authenticated'
 OR NOT EXISTS(SELECT 1 FROM public.perfiles WHERE id=auth.uid() AND lower(btrim(rol::text)) IN ('admin','superadmin'))
 THEN RAISE EXCEPTION 'Sin permiso' USING ERRCODE='42501'; END IF;
 UPDATE public.h360_avisos_pedidos SET leido_en=coalesce(leido_en,now()) WHERE id=p_id;
END $$;
CREATE OR REPLACE FUNCTION public.h360_reservar_avisos()
RETURNS SETOF public.h360_avisos_pedidos LANGUAGE sql SECURITY DEFINER SET search_path='' SET row_security=off AS $$
 WITH lote AS (SELECT id FROM public.h360_avisos_pedidos WHERE email_enviado_en IS NULL
 AND (bloqueado_hasta IS NULL OR bloqueado_hasta<now()) ORDER BY creado_en LIMIT 25 FOR UPDATE SKIP LOCKED)
 UPDATE public.h360_avisos_pedidos a SET token=gen_random_uuid(),bloqueado_hasta=now()+interval '10 minutes',
 intentos=intentos+1,ultimo_intento=now() FROM lote WHERE a.id=lote.id RETURNING a.*
$$;
REVOKE ALL ON FUNCTION public.h360_avisos_admin(),public.h360_leer_aviso(uuid),public.h360_reservar_avisos() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.h360_avisos_admin(),public.h360_leer_aviso(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.h360_reservar_avisos() TO service_role;
COMMIT;
