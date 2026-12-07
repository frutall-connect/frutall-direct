-- Permite que cada usuario autenticado consulte únicamente su propio rol
-- mediante frutall_rol_comercial(), una función SECURITY DEFINER que valida
-- auth.uid() y devuelve el rol asociado a esa sesión.
-- No concede lectura directa de perfiles ni cambia roles o políticas RLS.
GRANT EXECUTE ON FUNCTION public.frutall_rol_comercial() TO authenticated;
