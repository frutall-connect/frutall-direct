-- Permite que admin/superadmin corrijan el nombre visible de una variedad.
-- No abre permisos directos de UPDATE sobre variedades_producto.

CREATE OR REPLACE FUNCTION public.frutall_admin_actualizar_variedad(
  p_variedad_id uuid,
  p_nombre text
)
RETURNS text
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $fn$
DECLARE
  v_rol text;
  v_nombre text := pg_catalog.btrim(COALESCE(p_nombre, ''));
  v_nombre_anterior text;
  v_producto_base_id uuid;
  v_nombre_guardado text;
BEGIN
  v_rol := pg_catalog.lower(pg_catalog.btrim(public.frutall_rol_comercial()));
  IF v_rol NOT IN ('admin', 'superadmin') THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Rol no autorizado para editar variedades';
  END IF;

  IF p_variedad_id IS NULL OR v_nombre = '' OR pg_catalog.char_length(v_nombre) > 120 THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Identificador o nombre de variedad no válido';
  END IF;

  SELECT variedad.nombre, variedad.producto_base_id
    INTO v_nombre_anterior, v_producto_base_id
  FROM public.variedades_producto AS variedad
  WHERE variedad.id = p_variedad_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'No se encontró la variedad indicada';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.variedades_producto AS existente
    WHERE existente.producto_base_id IS NOT DISTINCT FROM v_producto_base_id
      AND existente.id <> p_variedad_id
      AND pg_catalog.lower(pg_catalog.btrim(existente.nombre)) = pg_catalog.lower(v_nombre)
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '23505', MESSAGE = 'Ya existe esa variedad para el mismo producto base';
  END IF;

  UPDATE public.variedades_producto
  SET nombre = v_nombre
  WHERE id = p_variedad_id
  RETURNING nombre INTO v_nombre_guardado;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'No se encontró la variedad indicada';
  END IF;

  -- Renombres posteriores: reemplaza el nombre antiguo solo cuando aparece
  -- en el título guardado del producto; conserva cualquier texto adicional.
  -- Reparación del caso ya guardado: Ajo/Ajo tierno o ajoete -> ... ajete.
  UPDATE public.productos AS producto
  SET nombre = CASE
    WHEN v_nombre_anterior <> v_nombre
      AND pg_catalog.strpos(pg_catalog.lower(producto.nombre), pg_catalog.lower(v_nombre_anterior)) > 0
    THEN pg_catalog.substr(
      producto.nombre,
      1,
      pg_catalog.strpos(pg_catalog.lower(producto.nombre), pg_catalog.lower(v_nombre_anterior)) - 1
    ) || v_nombre || pg_catalog.substr(
      producto.nombre,
      pg_catalog.strpos(pg_catalog.lower(producto.nombre), pg_catalog.lower(v_nombre_anterior))
        + pg_catalog.char_length(v_nombre_anterior)
    )
    ELSE pg_catalog.regexp_replace(producto.nombre, 'ajoete', 'ajete', 'gi')
  END
  FROM public.productos_base AS producto_base
  WHERE producto.variedad_id = p_variedad_id
    AND producto.producto_base_id = v_producto_base_id
    AND producto.producto_base_id = producto_base.id
    AND (
      (
        v_nombre_anterior <> v_nombre
        AND pg_catalog.strpos(pg_catalog.lower(producto.nombre), pg_catalog.lower(v_nombre_anterior)) > 0
      )
      OR (
        pg_catalog.lower(pg_catalog.btrim(producto_base.nombre)) = 'ajo'
        AND pg_catalog.lower(v_nombre) = 'ajo tierno o ajete'
        AND producto.nombre ~* 'ajoete'
      )
    );

  RETURN v_nombre_guardado;
END;
$fn$;

REVOKE ALL ON FUNCTION public.frutall_admin_actualizar_variedad(uuid, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.frutall_admin_actualizar_variedad(uuid, text)
  TO authenticated;
