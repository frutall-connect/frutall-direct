BEGIN;
CREATE TABLE IF NOT EXISTS public.h360_historial_seguridad (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 creado_en timestamptz NOT NULL DEFAULT now(),
 usuario_id uuid NOT NULL,
 empresa text,
 evento text NOT NULL,
 ip inet
);
ALTER TABLE public.h360_historial_seguridad ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.h360_historial_seguridad FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.h360_historial_seguridad FROM anon, authenticated;
GRANT ALL ON public.h360_historial_seguridad TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.h360_historial_seguridad_id_seq TO service_role;
CREATE INDEX IF NOT EXISTS h360_historial_seguridad_fecha ON public.h360_historial_seguridad(creado_en DESC);
COMMIT;
