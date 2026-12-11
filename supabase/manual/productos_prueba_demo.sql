-- Datos DEMO para revisar visualmente el catálogo FRUTALL.
-- Ejecutar una sola vez (o repetir de forma segura) en Supabase SQL Editor.
-- Inserta 10 productos con precios/stock ilustrativos y 10 ubicaciones DEMO.
-- Reutiliza antes artículos ya cargados que estén incompletos; conserva sus datos para revertirlos.
-- NO crea pedidos, pagos ni clientes ficticios.
-- Reversión: ejecutar supabase/manual/quitar_productos_prueba_demo.sql.
-- Los precios son orientativos para pruebas, no son una tarifa comercial vigente.

BEGIN;

-- Simula dentro de esta transacción la sesión del superadmin que ejecuta el
-- SQL Editor, para que las protecciones comerciales validen el rol real.
DO $claims$
DECLARE v_admin_id uuid;
BEGIN
  SELECT p.id INTO v_admin_id
  FROM public.perfiles p
  WHERE lower(btrim(p.rol::text)) = 'superadmin'
  ORDER BY p.id
  LIMIT 1;

  IF v_admin_id IS NULL THEN
    RAISE EXCEPTION 'No existe un perfil superadmin; no se ha insertado nada.';
  END IF;

  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claim.sub', v_admin_id::text, true);
  PERFORM set_config(
    'request.jwt.claims',
    jsonb_build_object('role','authenticated','sub',v_admin_id::text)::text,
    true
  );

  IF public.frutall_rol_comercial() <> 'superadmin' THEN
    RAISE EXCEPTION 'No se pudo validar el superadmin; no se ha insertado nada.';
  END IF;
END;
$claims$;

-- Respaldo privado de los registros modificados por este lote, para poder
-- restaurar sus valores originales sin tocar otros artículos.
CREATE TABLE IF NOT EXISTS public.frutall_demo_productos_respaldo (
  clave text PRIMARY KEY,
  producto_id uuid NOT NULL UNIQUE,
  es_nuevo boolean NOT NULL,
  valores_originales jsonb,
  creado_en timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.frutall_demo_ofertas_respaldo (
  clave text PRIMARY KEY,
  oferta_id text NOT NULL UNIQUE
);
ALTER TABLE public.frutall_demo_productos_respaldo ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.frutall_demo_ofertas_respaldo ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.frutall_demo_productos_respaldo, public.frutall_demo_ofertas_respaldo
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TEMP TABLE frutall_demo_muestra (
  orden integer PRIMARY KEY,
  clave text NOT NULL UNIQUE,
  nombre_base text NOT NULL,
  categoria_tienda text NOT NULL,
  precio numeric(10,2) NOT NULL CHECK (precio > 0),
  stock numeric(10,2) NOT NULL CHECK (stock > 0),
  unidad text NOT NULL,
  temporada boolean NOT NULL DEFAULT false,
  zona text NOT NULL,
  ubicacion text NOT NULL,
  producto_id uuid,
  variedad_id uuid,
  variedad text,
  es_nuevo boolean,
  id_nuevo uuid NOT NULL UNIQUE
) ON COMMIT DROP;

INSERT INTO frutall_demo_muestra VALUES
  (1,'DEMO_01','Naranja','Frutas',0.95,180,'kg',true,'Cámara de fruta','DEMO-FRUTA-A01',NULL,NULL,NULL,false,'d0000000-0000-4000-8000-000000000001'),
  (2,'DEMO_02','Limón','Frutas',1.10,120,'kg',true,'Cámara de fruta','DEMO-FRUTA-A02',NULL,NULL,NULL,false,'d0000000-0000-4000-8000-000000000002'),
  (3,'DEMO_03','Tomate','Verduras',1.45,100,'kg',false,'Cámara de verdura','DEMO-VERDURA-B01',NULL,NULL,NULL,false,'d0000000-0000-4000-8000-000000000003'),
  (4,'DEMO_04','Patata','Tubérculos',0.72,250,'kg',false,'Cámara de tubérculos','DEMO-TUBERCULO-C01',NULL,NULL,NULL,false,'d0000000-0000-4000-8000-000000000004'),
  (5,'DEMO_05','Plátano','Frutas',1.75,100,'kg',false,'Cámara de fruta','DEMO-FRUTA-A03',NULL,NULL,NULL,false,'d0000000-0000-4000-8000-000000000005'),
  (6,'DEMO_06','Aguacate','Tropicales y exóticas',2.60,55,'kg',false,'Cámara tropical','DEMO-TROPICAL-D01',NULL,NULL,NULL,false,'d0000000-0000-4000-8000-000000000006'),
  (7,'DEMO_07','Cebolla','Verduras',0.60,180,'kg',false,'Cámara de verdura','DEMO-VERDURA-B02',NULL,NULL,NULL,false,'d0000000-0000-4000-8000-000000000007'),
  (8,'DEMO_08','Lechuga','Verduras',0.78,90,'ud',false,'Cámara de verdura','DEMO-VERDURA-B03',NULL,NULL,NULL,false,'d0000000-0000-4000-8000-000000000008'),
  (9,'DEMO_09','Manzana','Frutas',1.80,110,'kg',true,'Cámara de fruta','DEMO-FRUTA-A04',NULL,NULL,NULL,false,'d0000000-0000-4000-8000-000000000009'),
  (10,'DEMO_10','Champiñón','Setas',2.80,35,'kg',false,'Cámara de setas','DEMO-SETAS-E01',NULL,NULL,NULL,false,'d0000000-0000-4000-8000-000000000010');

CREATE TEMP TABLE frutall_demo_imagenes (
  nombre_base text PRIMARY KEY,
  url text NOT NULL,
  licencia text NOT NULL,
  licencia_url text NOT NULL,
  credito text NOT NULL,
  fuente_url text NOT NULL
) ON COMMIT DROP;

INSERT INTO frutall_demo_imagenes VALUES
  ('Naranja','https://commons.wikimedia.org/wiki/Special:FilePath/Orange%20fruit.jpg','CC BY-SA 3.0','https://creativecommons.org/licenses/by-sa/3.0/','Nirajan_pant, “Orange fruit.jpg”, Wikimedia Commons, CC BY-SA 3.0; acreditar, enlazar licencia e indicar cambios; compartir adaptaciones bajo licencia compatible.','https://commons.wikimedia.org/wiki/File:Orange_fruit.jpg'),
  ('Limón','https://commons.wikimedia.org/wiki/Special:FilePath/Lemon_Fruit.jpg','CC BY 2.0','https://creativecommons.org/licenses/by/2.0/','Ben Dalton, “Lemon Fruit.jpg”, Wikimedia Commons (Flickr; revisado por FlickreviewR), CC BY 2.0; acreditar, enlazar licencia e indicar cambios.','https://commons.wikimedia.org/wiki/File:Lemon_Fruit.jpg'),
  ('Tomate','https://commons.wikimedia.org/wiki/Special:FilePath/Tomato%20fruit.jpg','CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/','Sivaanbrook, “Tomato fruit.jpg”, Wikimedia Commons, CC BY-SA 4.0; acreditar, enlazar licencia e indicar cambios; compartir adaptaciones bajo licencia compatible.','https://commons.wikimedia.org/wiki/File:Tomato_fruit.jpg'),
  ('Patata','https://commons.wikimedia.org/wiki/Special:FilePath/Potato.jpg','CC BY 2.0','https://creativecommons.org/licenses/by/2.0/','Andy Roberts, “Potato.jpg”, Wikimedia Commons (procedente de Flickr, verificado por FlickreviewR), CC BY 2.0; acreditar, enlazar licencia e indicar cambios.','https://commons.wikimedia.org/wiki/File:Potato.jpg'),
  ('Plátano','https://commons.wikimedia.org/wiki/Special:FilePath/Pl%C3%A1tano%20de%20Canarias%20Cavendish.jpg','CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/','Francesc Fort, “Plátano de Canarias Cavendish.jpg”, Wikimedia Commons, CC BY-SA 4.0; acreditar, enlazar licencia e indicar cambios; compartir adaptaciones bajo licencia compatible.','https://commons.wikimedia.org/wiki/File:Pl%C3%A1tano_de_Canarias_Cavendish.jpg'),
  ('Aguacate','https://commons.wikimedia.org/wiki/Special:FilePath/Avocados%20Fruit.jpg','CC0 1.0','https://creativecommons.org/publicdomain/zero/1.0/','စာကလေး SarKaLay, “Avocados Fruit.jpg”, Wikimedia Commons, CC0 1.0 (atribución recomendada).','https://commons.wikimedia.org/wiki/File:Avocados_Fruit.jpg'),
  ('Cebolla','https://commons.wikimedia.org/wiki/Special:FilePath/An_onion_bulbs.jpg','CC0 1.0','https://creativecommons.org/publicdomain/zero/1.0/','Salma kyari, “An onion bulbs.jpg”, Wikimedia Commons, CC0 1.0 (atribución recomendada).','https://commons.wikimedia.org/wiki/File:An_onion_bulbs.jpg'),
  ('Lechuga','https://commons.wikimedia.org/wiki/Special:FilePath/Lettuce_%284592724004%29.jpg','CC BY 2.0','https://creativecommons.org/licenses/by/2.0/','Ruth Hartnup, “Lettuce (4592724004).jpg”, Wikimedia Commons (Flickr; revisado por FlickreviewR 2), CC BY 2.0; acreditar, enlazar licencia e indicar cambios.','https://commons.wikimedia.org/wiki/File:Lettuce_(4592724004).jpg'),
  ('Manzana','https://commons.wikimedia.org/wiki/Special:FilePath/Apple_With_White_Background.jpg','CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/','Karl Thomas Moore, “Apple With White Background.jpg”, Wikimedia Commons, CC BY-SA 4.0; acreditar, enlazar licencia e indicar cambios; compartir adaptaciones bajo licencia compatible.','https://commons.wikimedia.org/wiki/File:Apple_With_White_Background.jpg'),
  ('Champiñón','https://commons.wikimedia.org/wiki/Special:FilePath/A%20White%20Mushrooms%20in%20Hong%20Kong.jpg','CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/','Peachyeung316, “A White Mushrooms in Hong Kong.jpg”, Wikimedia Commons, CC BY-SA 4.0; acreditar, enlazar licencia e indicar cambios; compartir adaptaciones bajo licencia compatible.','https://commons.wikimedia.org/wiki/File:A_White_Mushrooms_in_Hong_Kong.jpg');

DO $seed$
DECLARE
  r record;
  v_base_id uuid;
  v_variedad_id uuid;
  v_variedad text;
  v_producto_id uuid;
  v_es_nuevo boolean;
  v_valores jsonb;
  v_categoria_id uuid;
  v_ubicacion_id bigint;
  v_imagen text;
  v_credito text;
  v_licencia text;
  v_licencia_url text;
  v_fuente_url text;
  v_oferta_id text;
  v_productos integer := 0;
BEGIN
  -- Resolver los artículos ya creados, reutilizando primero filas sin precio,
  -- sin stock o deshabilitadas. Nunca se cambia una referencia comercial activa.
  FOR r IN SELECT * FROM frutall_demo_muestra ORDER BY orden LOOP
    SELECT pb.id INTO v_base_id
    FROM public.productos_base pb
    WHERE lower(btrim(pb.nombre)) = lower(btrim(r.nombre_base))
    ORDER BY pb.id
    LIMIT 1;
    IF v_base_id IS NULL THEN
      RAISE EXCEPTION 'No se encuentra el producto base "%"; no se ha insertado el lote.', r.nombre_base;
    END IF;

    SELECT c.id INTO v_categoria_id
    FROM public.categorias c
    WHERE lower(btrim(c.nombre)) = lower(btrim(r.categoria_tienda))
      AND coalesce(c.activo,true)
    ORDER BY c.id
    LIMIT 1;
    IF v_categoria_id IS NULL THEN
      RAISE EXCEPTION 'No existe la categoría de tienda "%"; no se ha insertado el lote.', r.categoria_tienda;
    END IF;

    SELECT b.producto_id,b.es_nuevo INTO v_producto_id,v_es_nuevo
    FROM public.frutall_demo_productos_respaldo b WHERE b.clave=r.clave;

    IF v_producto_id IS NOT NULL THEN
      SELECT p.variedad_id,vp.nombre INTO v_variedad_id,v_variedad
      FROM public.productos p
      LEFT JOIN public.variedades_producto vp ON vp.id=p.variedad_id
      WHERE p.id=v_producto_id;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'No se encuentra el artículo DEMO previo "%"; no se ha cambiado nada.', r.nombre_base;
      END IF;
    ELSE
      SELECT p.id,p.variedad_id,vp.nombre,to_jsonb(p)
        INTO v_producto_id,v_variedad_id,v_variedad,v_valores
      FROM public.productos p
      LEFT JOIN public.variedades_producto vp ON vp.id=p.variedad_id
      WHERE p.producto_base_id=v_base_id
        AND (coalesce(p.precio,0)<=0 OR coalesce(p.stock,0)<=0
          OR p.disponible IS NOT TRUE OR nullif(btrim(coalesce(p.unidad,'')),'') IS NULL)
        AND NOT EXISTS (SELECT 1 FROM public.frutall_demo_productos_respaldo b WHERE b.producto_id=p.id)
        AND NOT EXISTS (SELECT 1 FROM public.ofertas_home o WHERE o.producto_id=p.id
          AND o.activa IS TRUE AND o.fin_at>now())
      ORDER BY (p.disponible IS TRUE) ASC, coalesce(p.stock,0), coalesce(p.precio,0), p.id
      LIMIT 1;

      IF v_producto_id IS NOT NULL THEN
        v_es_nuevo := false;
        INSERT INTO public.frutall_demo_productos_respaldo(clave,producto_id,es_nuevo,valores_originales)
        VALUES (r.clave,v_producto_id,false,v_valores);
      ELSE
        -- Solo si aún no hay artículo del catálogo, usar una variedad libre;
        -- si todas existen, no se duplica ni se pisa ningún producto vendible.
        SELECT vp.id,vp.nombre INTO v_variedad_id,v_variedad
        FROM public.variedades_producto vp
        WHERE vp.producto_base_id=v_base_id
          AND NOT EXISTS (SELECT 1 FROM public.productos p WHERE p.variedad_id=vp.id)
        ORDER BY vp.premium DESC NULLS LAST,vp.nombre,vp.id
        LIMIT 1;
        IF v_variedad_id IS NULL THEN
          RAISE EXCEPTION 'Todas las variedades de "%" ya tienen producto y no hay ninguno pendiente de precio/stock. No se creó ningún duplicado; el lote se revirtió.',r.nombre_base;
        END IF;
        v_producto_id:=r.id_nuevo;
        v_es_nuevo:=true;
        v_valores:=NULL;
        INSERT INTO public.frutall_demo_productos_respaldo(clave,producto_id,es_nuevo,valores_originales)
        VALUES (r.clave,v_producto_id,true,NULL);
      END IF;
    END IF;

    UPDATE frutall_demo_muestra SET producto_id=v_producto_id,variedad_id=v_variedad_id,
      variedad=v_variedad,es_nuevo=v_es_nuevo WHERE clave=r.clave;
  END LOOP;

  -- Ubicaciones claramente identificadas como DEMO, repetibles sin duplicarlas.
  FOR r IN SELECT * FROM frutall_demo_muestra ORDER BY orden LOOP
    INSERT INTO public.ubicaciones(codigo,tipo)
    SELECT r.ubicacion, r.zona
    WHERE NOT EXISTS (
      SELECT 1 FROM public.ubicaciones u
      WHERE lower(btrim(u.codigo))=lower(btrim(r.ubicacion))
        AND lower(btrim(u.tipo))=lower(btrim(r.zona))
    );
  END LOOP;

  FOR r IN SELECT * FROM frutall_demo_muestra ORDER BY orden LOOP
    SELECT pb.id INTO v_base_id FROM public.productos_base pb
    WHERE lower(btrim(pb.nombre))=lower(btrim(r.nombre_base)) ORDER BY pb.id LIMIT 1;

    SELECT i.url,i.credito,i.licencia,i.licencia_url,i.fuente_url
      INTO v_imagen,v_credito,v_licencia,v_licencia_url,v_fuente_url
    FROM frutall_demo_imagenes i
    WHERE i.nombre_base=r.nombre_base;

    SELECT c.id INTO v_categoria_id FROM public.categorias c
    WHERE lower(btrim(c.nombre))=lower(btrim(r.categoria_tienda))
      AND coalesce(c.activo,true) ORDER BY c.id LIMIT 1;

    SELECT u.id INTO v_ubicacion_id FROM public.ubicaciones u
    WHERE lower(btrim(u.codigo))=lower(btrim(r.ubicacion))
      AND lower(btrim(u.tipo))=lower(btrim(r.zona))
    ORDER BY u.id LIMIT 1;

    IF r.es_nuevo THEN
      INSERT INTO public.productos(
        id,nombre,descripcion,precio,stock,unidad,categoria,categoria_id,
        producto_base_id,variedad_id,imagen,imagen_url,ubicacion_id,
        imagen_credito,imagen_licencia,imagen_licencia_url,imagen_fuente_url,
        disponible,visible_catalogo,es_de_temporada,created_at
      ) VALUES (
        r.producto_id,concat_ws(' ',r.nombre_base,r.variedad),
        'ARTÍCULO DEMO FRUTALL: datos ilustrativos para pruebas de catálogo y pedidos. Retirar antes de apertura comercial.',
        r.precio,r.stock,r.unidad,r.categoria_tienda,v_categoria_id,
        v_base_id,r.variedad_id,v_imagen,v_imagen,v_ubicacion_id,
        v_credito,v_licencia,v_licencia_url,v_fuente_url,true,true,r.temporada,now()
      );
    ELSE
      UPDATE public.productos SET
        descripcion='ARTÍCULO DEMO FRUTALL: datos ilustrativos para pruebas de catálogo y pedidos. Retirar antes de apertura comercial.',
        precio=r.precio,stock=r.stock,unidad=r.unidad,categoria=r.categoria_tienda,
        categoria_id=v_categoria_id,imagen=v_imagen,imagen_url=v_imagen,
        ubicacion_id=v_ubicacion_id,imagen_credito=v_credito,imagen_licencia=v_licencia,
        imagen_licencia_url=v_licencia_url,imagen_fuente_url=v_fuente_url,
        disponible=true,visible_catalogo=true,es_de_temporada=r.temporada
      WHERE id=r.producto_id;
    END IF;
    v_productos:=v_productos+1;
  END LOOP;

  -- Tres ofertas activas durante siete días; se actualizan por clave DEMO.
  FOR r IN SELECT * FROM frutall_demo_muestra WHERE orden IN (1,3,6) ORDER BY orden LOOP
    SELECT o.oferta_id INTO v_oferta_id FROM public.frutall_demo_ofertas_respaldo o WHERE o.clave=r.clave;
    IF v_oferta_id IS NULL THEN
      INSERT INTO public.ofertas_home(producto_id,precio_referencia,precio_oferta,inicio_at,fin_at,activa)
      VALUES (r.producto_id,r.precio,
        CASE r.orden WHEN 1 THEN 0.85 WHEN 3 THEN 1.29 ELSE 2.35 END,
        now(),now()+interval '7 days',true)
      RETURNING id::text INTO v_oferta_id;
      INSERT INTO public.frutall_demo_ofertas_respaldo(clave,oferta_id) VALUES (r.clave,v_oferta_id);
    ELSE
      UPDATE public.ofertas_home SET producto_id=r.producto_id,precio_referencia=r.precio,
        precio_oferta=CASE r.orden WHEN 1 THEN 0.85 WHEN 3 THEN 1.29 ELSE 2.35 END,
        inicio_at=now(),fin_at=now()+interval '7 days',activa=true
      WHERE id::text=v_oferta_id;
      IF NOT FOUND THEN RAISE EXCEPTION 'No se encuentra la oferta DEMO previa para %; no se ha confirmado el lote.',r.nombre_base; END IF;
    END IF;
  END LOOP;

  RAISE NOTICE 'Lote DEMO preparado: % artículos (sin duplicarlos), 10 ubicaciones, 3 ofertas por 7 días y 3 productos de temporada.', v_productos;
END;
$seed$;

-- Limpiar los claims simulados antes de confirmar la transacción.
SELECT set_config('request.jwt.claim.role', '', true);
SELECT set_config('request.jwt.claim.sub', '', true);
SELECT set_config('request.jwt.claims', '{}', true);

COMMIT;

-- Resumen posterior para confirmar que el lote quedó visible en la app.
SELECT p.id, p.nombre, p.categoria, p.precio, p.stock, p.unidad,
       p.es_de_temporada,
       u.tipo AS zona, u.codigo AS ubicacion
FROM public.productos p
JOIN public.frutall_demo_productos_respaldo b ON b.producto_id=p.id
LEFT JOIN public.ubicaciones u ON u.id=p.ubicacion_id
ORDER BY p.nombre;

SELECT p.nombre, o.precio_referencia, o.precio_oferta, o.inicio_at, o.fin_at, o.activa
FROM public.frutall_demo_ofertas_respaldo b
JOIN public.ofertas_home o ON o.id::text=b.oferta_id
JOIN public.productos p ON p.id=o.producto_id
ORDER BY o.inicio_at DESC;
