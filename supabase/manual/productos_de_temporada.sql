-- Marca los artículos de temporada. Los productos existentes quedan desmarcados.
-- Ejecutar una vez en SQL Editor del proyecto Supabase de FRUTALL.
ALTER TABLE public.productos
  ADD COLUMN IF NOT EXISTS es_de_temporada boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.productos.es_de_temporada IS
  'Indica si el artículo debe destacarse en la sección Productos de temporada del catálogo.';
