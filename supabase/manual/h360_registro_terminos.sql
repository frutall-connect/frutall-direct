-- Ejecutar una vez en el SQL Editor del proyecto Supabase de la app.
BEGIN;
CREATE TABLE IF NOT EXISTS public.h360_aceptaciones_terminos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 usuario_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 version text NOT NULL,
 aceptado_en timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.h360_aceptaciones_terminos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.h360_aceptaciones_terminos FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION public.h360_aceptar_terminos()
RETURNS timestamptz
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE v_usuario uuid := auth.uid(); v_fecha timestamptz;
BEGIN
 IF v_usuario IS NULL THEN RAISE EXCEPTION 'Sesion requerida'; END IF;
 INSERT INTO public.h360_aceptaciones_terminos(usuario_id,version)
 VALUES (v_usuario,'revision-2') RETURNING aceptado_en INTO v_fecha;
 RETURN v_fecha;
END;
$$;
REVOKE ALL ON FUNCTION public.h360_aceptar_terminos() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.h360_aceptar_terminos() TO authenticated;
COMMIT;
