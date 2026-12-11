-- Datos DEMO para revisar visualmente el catálogo FRUTALL.
-- Ejecutar una sola vez (o repetir de forma segura) en Supabase SQL Editor.
-- Inserta 10 productos con precios/stock ilustrativos y 10 ubicaciones DEMO.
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

CREATE TEMP TABLE frutall_demo_muestra (
  orden integer PRIMARY KEY,
  nombre_base text NOT NULL,
  categoria_tienda text NOT NULL,
  precio numeric(10,2) NOT NULL CHECK (precio > 0),
  stock numeric(10,2) NOT NULL CHECK (stock > 0),
  unidad text NOT NULL,
  temporada boolean NOT NULL DEFAULT false,
  zona text NOT NULL,
  ubicacion text NOT NULL,
  producto_id uuid NOT NULL UNIQUE
) ON COMMIT DROP;

INSERT INTO frutall_demo_muestra VALUES
  (1,'Naranja','Frutas',0.95,180,'kg',true,'Cámara de fruta','DEMO-FRUTA-A01','d0000000-0000-4000-8000-000000000001'),
  (2,'Limón','Frutas',1.10,120,'kg',true,'Cámara de fruta','DEMO-FRUTA-A02','d0000000-0000-4000-8000-000000000002'),
  (3,'Tomate','Verduras',1.45,100,'kg',false,'Cámara de verdura','DEMO-VERDURA-B01','d0000000-0000-4000-8000-000000000003'),
  (4,'Patata','Tubérculos',0.72,250,'kg',false,'Cámara de tubérculos','DEMO-TUBERCULO-C01','d0000000-0000-4000-8000-000000000004'),
  (5,'Plátano','Frutas',1.75,100,'kg',false,'Cámara de fruta','DEMO-FRUTA-A03','d0000000-0000-4000-8000-000000000005'),
  (6,'Aguacate','Tropicales y exóticas',2.60,55,'kg',false,'Cámara tropical','DEMO-TROPICAL-D01','d0000000-0000-4000-8000-000000000006'),
  (7,'Cebolla','Verduras',0.60,180,'kg',false,'Cámara de verdura','DEMO-VERDURA-B02','d0000000-0000-4000-8000-000000000007'),
  (8,'Lechuga','Verduras',0.78,90,'ud',false,'Cámara de verdura','DEMO-VERDURA-B03','d0000000-0000-4000-8000-000000000008'),
  (9,'Manzana','Frutas',1.80,110,'kg',true,'Cámara de fruta','DEMO-FRUTA-A04','d0000000-0000-4000-8000-000000000009'),
  (10,'Champiñón','Setas',2.80,35,'kg',false,'Cámara de setas','DEMO-SETAS-E01','d0000000-0000-4000-8000-000000000010');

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
  v_categoria_id uuid;
  v_ubicacion_id bigint;
  v_imagen text;
  v_credito text;
  v_licencia text;
  v_licencia_url text;
  v_fuente_url text;
  v_insertados integer := 0;
BEGIN
  -- Revisiones completas antes de insertar: evita un lote parcial.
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

    IF NOT EXISTS (
      SELECT 1
      FROM public.variedades_producto vp
      WHERE vp.producto_base_id = v_base_id
        AND NOT EXISTS (
          SELECT 1 FROM public.productos p
          WHERE p.producto_base_id=v_base_id
            AND p.variedad_id=vp.id
            AND p.id<>r.producto_id
        )
    ) THEN
      RAISE EXCEPTION 'No queda una variedad libre para "%"; no se ha insertado el lote ni se han creado duplicados.', r.nombre_base;
    END IF;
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

    SELECT vp.id, vp.nombre, nullif(btrim(coalesce(vp.imagen_url,'')),'')
      INTO v_variedad_id, v_variedad, v_imagen
    FROM public.variedades_producto vp
    WHERE vp.producto_base_id=v_base_id
      AND NOT EXISTS (
        SELECT 1 FROM public.productos p
        WHERE p.producto_base_id=v_base_id
          AND p.variedad_id=vp.id
          AND p.id<>r.producto_id
      )
    ORDER BY vp.premium DESC NULLS LAST, vp.nombre, vp.id
    LIMIT 1;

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

    IF EXISTS (
      SELECT 1 FROM public.productos p
      WHERE p.producto_base_id=v_base_id
        AND p.variedad_id=v_variedad_id
        AND p.id<>r.producto_id
    ) THEN
      RAISE EXCEPTION 'Ya existe un producto vendible para % / %. Revisa duplicados antes de cargar DEMO.', r.nombre_base, v_variedad;
    END IF;

    INSERT INTO public.productos(
      id,nombre,descripcion,precio,stock,unidad,categoria,categoria_id,
      producto_base_id,variedad_id,imagen,imagen_url,ubicacion_id,
      imagen_credito,imagen_licencia,imagen_licencia_url,imagen_fuente_url,
      disponible,visible_catalogo,es_de_temporada,created_at
    ) VALUES (
      r.producto_id,
      concat_ws(' ',r.nombre_base,v_variedad),
      'ARTÍCULO DEMO FRUTALL: datos ilustrativos para pruebas de catálogo y pedidos. Retirar antes de apertura comercial.',
      r.precio,r.stock,r.unidad,r.categoria_tienda,v_categoria_id,
      v_base_id,v_variedad_id,v_imagen,v_imagen,v_ubicacion_id,
      v_credito,v_licencia,v_licencia_url,v_fuente_url,
      true,true,r.temporada,now()
    )
    ON CONFLICT (id) DO UPDATE SET
      nombre=excluded.nombre,
      descripcion=excluded.descripcion,
      precio=excluded.precio,
      stock=excluded.stock,
      unidad=excluded.unidad,
      categoria=excluded.categoria,
      categoria_id=excluded.categoria_id,
      producto_base_id=excluded.producto_base_id,
      variedad_id=excluded.variedad_id,
      imagen=excluded.imagen,
      imagen_url=excluded.imagen_url,
      ubicacion_id=excluded.ubicacion_id,
      imagen_credito=excluded.imagen_credito,
      imagen_licencia=excluded.imagen_licencia,
      imagen_licencia_url=excluded.imagen_licencia_url,
      imagen_fuente_url=excluded.imagen_fuente_url,
      disponible=excluded.disponible,
      visible_catalogo=excluded.visible_catalogo,
      es_de_temporada=excluded.es_de_temporada;
    v_insertados := v_insertados + 1;
  END LOOP;

  -- Tres ofertas activas durante siete días para revisar el carrusel del home.
  -- Se sustituyen solo las ofertas asociadas a los IDs DEMO de este paquete.
  DELETE FROM public.ofertas_home
  WHERE producto_id IN (
    'd0000000-0000-4000-8000-000000000001'::uuid,
    'd0000000-0000-4000-8000-000000000003'::uuid,
    'd0000000-0000-4000-8000-000000000006'::uuid
  );

  INSERT INTO public.ofertas_home(
    producto_id,precio_referencia,precio_oferta,inicio_at,fin_at,activa
  ) VALUES
    ('d0000000-0000-4000-8000-000000000001',0.95,0.85,now(),now()+interval '7 days',true),
    ('d0000000-0000-4000-8000-000000000003',1.45,1.29,now(),now()+interval '7 days',true),
    ('d0000000-0000-4000-8000-000000000006',2.60,2.35,now(),now()+interval '7 days',true);

  RAISE NOTICE 'Lote DEMO preparado: % productos, 10 ubicaciones, 3 ofertas por 7 días y 3 productos de temporada.', v_insertados;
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
LEFT JOIN public.ubicaciones u ON u.id=p.ubicacion_id
WHERE p.id::text LIKE 'd0000000-0000-4000-8000-0000000000%'
ORDER BY p.nombre;

SELECT p.nombre, o.precio_referencia, o.precio_oferta, o.inicio_at, o.fin_at, o.activa
FROM public.ofertas_home o
JOIN public.productos p ON p.id=o.producto_id
WHERE o.producto_id IN (
  'd0000000-0000-4000-8000-000000000001'::uuid,
  'd0000000-0000-4000-8000-000000000003'::uuid,
  'd0000000-0000-4000-8000-000000000006'::uuid
)
ORDER BY o.inicio_at DESC;
