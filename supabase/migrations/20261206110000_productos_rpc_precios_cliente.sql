BEGIN;

-- Devuelve únicamente los campos necesarios para el precio exacto.
-- El catálogo se lee con privilegios del propietario de la función para no
-- conceder SELECT general sobre productos a todos los usuarios autenticados.
CREATE FUNCTION public.frutall_admin_productos_precios()
RETURNS TABLE (id uuid, nombre text, unidad text, precio numeric)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $fn$
BEGIN
  IF public.frutall_rol_comercial() NOT IN ('admin','superadmin') THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Rol no autorizado';
  END IF;

  RETURN QUERY
    SELECT p.id, p.nombre::text, p.unidad::text, p.precio::numeric
    FROM public.productos AS p
    ORDER BY p.nombre;
END;
$fn$;

REVOKE ALL ON FUNCTION public.frutall_admin_productos_precios()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.frutall_admin_productos_precios()
  TO authenticated;

COMMIT;
