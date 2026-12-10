-- Datos fiscales, IBAN opcional, domicilios de entrega y copia inmutable en pedidos.
-- Ejecutar una vez en Supabase SQL Editor. No crea ni ejecuta cargos bancarios.
BEGIN;

CREATE TABLE IF NOT EXISTS public.frutall_datos_fiscales_clientes (
  cliente_id uuid PRIMARY KEY REFERENCES public.perfiles(id) ON DELETE CASCADE,
  nombre_fiscal text,
  nombre_comercial text,
  nif_cif text,
  direccion_fiscal text,
  iban text,
  actualizado_en timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE TABLE IF NOT EXISTS public.frutall_direcciones_entrega (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  cliente_id uuid NOT NULL REFERENCES public.perfiles(id) ON DELETE CASCADE,
  alias text NOT NULL,
  direccion text NOT NULL,
  codigo_postal text NOT NULL DEFAULT '',
  localidad text NOT NULL DEFAULT '',
  provincia text NOT NULL DEFAULT '',
  pais text NOT NULL DEFAULT 'España',
  indicaciones text NOT NULL DEFAULT '',
  predeterminada boolean NOT NULL DEFAULT false,
  activa boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  actualizado_en timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE UNIQUE INDEX IF NOT EXISTS frutall_direcciones_entrega_una_predeterminada
  ON public.frutall_direcciones_entrega (cliente_id)
  WHERE activa AND predeterminada;
CREATE INDEX IF NOT EXISTS frutall_direcciones_entrega_cliente
  ON public.frutall_direcciones_entrega (cliente_id, activa, predeterminada DESC, created_at);

ALTER TABLE public.frutall_datos_fiscales_clientes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.frutall_direcciones_entrega ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.frutall_datos_fiscales_clientes, public.frutall_direcciones_entrega
  FROM PUBLIC, anon, authenticated, service_role;

-- Los datos que ya están en perfiles sirven como punto de partida para no bloquear
-- a clientes actuales. La dirección antigua pasa a ser su destino principal inicial.
INSERT INTO public.frutall_datos_fiscales_clientes
  (cliente_id, nombre_fiscal, nombre_comercial, nif_cif, direccion_fiscal)
SELECT p.id, p.empresa, p.empresa, p.cif, p.direccion
FROM public.perfiles p
WHERE p.rol::text = 'cliente'
ON CONFLICT (cliente_id) DO NOTHING;

INSERT INTO public.frutall_direcciones_entrega
  (cliente_id, alias, direccion, predeterminada)
SELECT p.id, 'Dirección principal', p.direccion, true
FROM public.perfiles p
WHERE p.rol::text = 'cliente' AND NULLIF(pg_catalog.btrim(p.direccion), '') IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM public.frutall_direcciones_entrega d WHERE d.cliente_id = p.id AND d.activa)
ON CONFLICT DO NOTHING;

-- Los perfiles creados después de instalar este SQL también reciben datos iniciales.
CREATE OR REPLACE FUNCTION public.frutall_inicializar_datos_empresa_cliente()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $fn$
BEGIN
  IF NEW.rol::text = 'cliente' THEN
    INSERT INTO public.frutall_datos_fiscales_clientes AS datos_actuales
      (cliente_id, nombre_fiscal, nombre_comercial, nif_cif, direccion_fiscal)
    VALUES (NEW.id, NEW.empresa, NEW.empresa, NEW.cif, NEW.direccion)
    ON CONFLICT (cliente_id) DO UPDATE SET
      nombre_fiscal=COALESCE(NULLIF(pg_catalog.btrim(datos_actuales.nombre_fiscal),''),EXCLUDED.nombre_fiscal),
      nombre_comercial=COALESCE(NULLIF(pg_catalog.btrim(datos_actuales.nombre_comercial),''),EXCLUDED.nombre_comercial),
      nif_cif=COALESCE(NULLIF(pg_catalog.btrim(datos_actuales.nif_cif),''),EXCLUDED.nif_cif),
      direccion_fiscal=COALESCE(NULLIF(pg_catalog.btrim(datos_actuales.direccion_fiscal),''),EXCLUDED.direccion_fiscal);
    IF NULLIF(pg_catalog.btrim(NEW.direccion), '') IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM public.frutall_direcciones_entrega e WHERE e.cliente_id=NEW.id AND e.activa) THEN
      INSERT INTO public.frutall_direcciones_entrega
        (cliente_id, alias, direccion, predeterminada)
      VALUES (NEW.id, 'Dirección principal', NEW.direccion, true)
      ON CONFLICT DO NOTHING;
    END IF;
  END IF;
  RETURN NEW;
END;
$fn$;
DROP TRIGGER IF EXISTS frutall_inicializar_datos_empresa_cliente ON public.perfiles;
CREATE TRIGGER frutall_inicializar_datos_empresa_cliente
  AFTER INSERT ON public.perfiles
  FOR EACH ROW EXECUTE FUNCTION public.frutall_inicializar_datos_empresa_cliente();
DROP TRIGGER IF EXISTS frutall_completar_datos_empresa_cliente ON public.perfiles;
CREATE TRIGGER frutall_completar_datos_empresa_cliente
  AFTER UPDATE OF empresa, direccion, cif ON public.perfiles
  FOR EACH ROW EXECUTE FUNCTION public.frutall_inicializar_datos_empresa_cliente();
REVOKE ALL ON FUNCTION public.frutall_inicializar_datos_empresa_cliente()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.frutall_validar_iban(p_iban text)
RETURNS boolean
LANGUAGE plpgsql IMMUTABLE STRICT SET search_path = ''
AS $fn$
DECLARE
  v_iban text := pg_catalog.upper(pg_catalog.regexp_replace(pg_catalog.btrim(p_iban), '[[:space:]]', '', 'g'));
  v_rotado text;
  v_caracter text;
  v_digitos text;
  v_resto integer := 0;
  v_codigo integer;
  i integer;
  j integer;
BEGIN
  IF v_iban !~ '^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$' THEN RETURN false; END IF;
  v_rotado := pg_catalog.substr(v_iban, 5) || pg_catalog.substr(v_iban, 1, 4);
  FOR i IN 1..pg_catalog.char_length(v_rotado) LOOP
    v_caracter := pg_catalog.substr(v_rotado, i, 1);
    IF v_caracter ~ '^[0-9]$' THEN v_digitos := v_caracter;
    ELSE v_codigo := pg_catalog.ascii(v_caracter) - 55; v_digitos := v_codigo::text; END IF;
    FOR j IN 1..pg_catalog.char_length(v_digitos) LOOP
      v_resto := (v_resto * 10 + pg_catalog.ascii(pg_catalog.substr(v_digitos, j, 1)) - 48) % 97;
    END LOOP;
  END LOOP;
  RETURN v_resto = 1;
END;
$fn$;
REVOKE ALL ON FUNCTION public.frutall_validar_iban(text) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.frutall_cuenta_empresa()
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET row_security = off
AS $fn$
DECLARE v_rol text; v_resultado jsonb;
BEGIN
  IF COALESCE(auth.role(), '') <> 'authenticated' OR auth.uid() IS NULL THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Autenticación requerida';
  END IF;
  SELECT pg_catalog.lower(pg_catalog.btrim(p.rol::text)) INTO v_rol
  FROM public.perfiles p WHERE p.id = auth.uid();
  IF v_rol IS DISTINCT FROM 'cliente' THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Solo el cliente puede consultar sus datos de empresa';
  END IF;
  SELECT pg_catalog.jsonb_build_object(
    'nombre_fiscal', COALESCE(d.nombre_fiscal, p.empresa, ''),
    'nombre_comercial', COALESCE(d.nombre_comercial, p.empresa, ''),
    'nif_cif', COALESCE(d.nif_cif, p.cif, ''),
    'direccion_fiscal', COALESCE(d.direccion_fiscal, p.direccion, ''),
    'iban', COALESCE(d.iban, ''),
    'direcciones', COALESCE((
      SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', e.id, 'alias', e.alias, 'direccion', e.direccion,
        'codigo_postal', e.codigo_postal, 'localidad', e.localidad,
        'provincia', e.provincia, 'pais', e.pais, 'indicaciones', e.indicaciones,
        'predeterminada', e.predeterminada)
        ORDER BY e.predeterminada DESC, e.created_at, e.id)
      FROM public.frutall_direcciones_entrega e
      WHERE e.cliente_id = auth.uid() AND e.activa
    ), '[]'::jsonb)
  ) INTO v_resultado
  FROM public.perfiles p
  LEFT JOIN public.frutall_datos_fiscales_clientes d ON d.cliente_id = p.id
  WHERE p.id = auth.uid();
  RETURN v_resultado;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.frutall_cuenta_empresa_guardar(
  p_nombre_fiscal text, p_nombre_comercial text, p_nif_cif text,
  p_direccion_fiscal text, p_iban text
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET row_security = off
AS $fn$
DECLARE v_rol text; v_iban text; v_resultado jsonb;
BEGIN
  IF COALESCE(auth.role(), '') <> 'authenticated' OR auth.uid() IS NULL THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Autenticación requerida';
  END IF;
  SELECT pg_catalog.lower(pg_catalog.btrim(p.rol::text)) INTO v_rol
  FROM public.perfiles p WHERE p.id = auth.uid();
  IF v_rol IS DISTINCT FROM 'cliente' THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Solo el cliente puede cambiar sus datos de empresa';
  END IF;
  IF NULLIF(pg_catalog.btrim(COALESCE(p_nombre_fiscal, '')), '') IS NULL
    OR NULLIF(pg_catalog.btrim(COALESCE(p_nif_cif, '')), '') IS NULL
    OR NULLIF(pg_catalog.btrim(COALESCE(p_direccion_fiscal, '')), '') IS NULL
    OR pg_catalog.char_length(p_nombre_fiscal) > 200
    OR pg_catalog.char_length(p_nombre_comercial) > 200
    OR pg_catalog.char_length(p_nif_cif) > 40
    OR pg_catalog.char_length(p_direccion_fiscal) > 1000 THEN
    RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Completa los datos fiscales obligatorios y revisa su longitud';
  END IF;
  v_iban := pg_catalog.upper(pg_catalog.regexp_replace(pg_catalog.btrim(COALESCE(p_iban, '')), '[[:space:]]', '', 'g'));
  IF v_iban <> '' AND NOT public.frutall_validar_iban(v_iban) THEN
    RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='El IBAN no tiene un formato o dígito de control válido';
  END IF;
  INSERT INTO public.frutall_datos_fiscales_clientes
    (cliente_id, nombre_fiscal, nombre_comercial, nif_cif, direccion_fiscal, iban, actualizado_en)
  VALUES (auth.uid(), pg_catalog.btrim(p_nombre_fiscal), NULLIF(pg_catalog.btrim(COALESCE(p_nombre_comercial, '')), ''),
    pg_catalog.upper(pg_catalog.btrim(p_nif_cif)), pg_catalog.btrim(p_direccion_fiscal), NULLIF(v_iban, ''), pg_catalog.now())
  ON CONFLICT (cliente_id) DO UPDATE SET
    nombre_fiscal=EXCLUDED.nombre_fiscal, nombre_comercial=EXCLUDED.nombre_comercial,
    nif_cif=EXCLUDED.nif_cif, direccion_fiscal=EXCLUDED.direccion_fiscal,
    iban=EXCLUDED.iban, actualizado_en=EXCLUDED.actualizado_en;
  -- Mantener los campos históricos sincronizados con las comprobaciones del checkout.
  UPDATE public.perfiles SET
    empresa=COALESCE(NULLIF(pg_catalog.btrim(p_nombre_comercial), ''), pg_catalog.btrim(p_nombre_fiscal)),
    direccion=pg_catalog.btrim(p_direccion_fiscal),
    cif=pg_catalog.upper(pg_catalog.btrim(p_nif_cif))
  WHERE id=auth.uid();
  SELECT pg_catalog.jsonb_build_object('ok', true) INTO v_resultado;
  RETURN v_resultado;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.frutall_cuenta_direccion_guardar(
  p_id uuid, p_alias text, p_direccion text, p_codigo_postal text,
  p_localidad text, p_provincia text, p_pais text, p_indicaciones text,
  p_predeterminada boolean
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET row_security = off
AS $fn$
DECLARE v_rol text; v_id uuid; v_predeterminada boolean;
BEGIN
  IF COALESCE(auth.role(), '') <> 'authenticated' OR auth.uid() IS NULL THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Autenticación requerida';
  END IF;
  SELECT pg_catalog.lower(pg_catalog.btrim(p.rol::text)) INTO v_rol
  FROM public.perfiles p WHERE p.id = auth.uid();
  IF v_rol IS DISTINCT FROM 'cliente' THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Solo el cliente puede gestionar sus direcciones';
  END IF;
  IF NULLIF(pg_catalog.btrim(COALESCE(p_alias, '')), '') IS NULL
    OR NULLIF(pg_catalog.btrim(COALESCE(p_direccion, '')), '') IS NULL
    OR pg_catalog.char_length(p_alias) > 120 OR pg_catalog.char_length(p_direccion) > 500
    OR pg_catalog.char_length(COALESCE(p_codigo_postal, '')) > 20
    OR pg_catalog.char_length(COALESCE(p_localidad, '')) > 120
    OR pg_catalog.char_length(COALESCE(p_provincia, '')) > 120
    OR pg_catalog.char_length(COALESCE(p_pais, '')) > 120
    OR pg_catalog.char_length(COALESCE(p_indicaciones, '')) > 1000 THEN
    RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Revisa el alias, la dirección y los demás campos';
  END IF;
  v_id := COALESCE(p_id, pg_catalog.gen_random_uuid());
  PERFORM 1 FROM public.frutall_direcciones_entrega
  WHERE id = v_id AND cliente_id = auth.uid() AND activa FOR UPDATE;
  IF p_id IS NOT NULL AND NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='La dirección no pertenece a esta cuenta';
  END IF;
  v_predeterminada := COALESCE(p_predeterminada, false) OR NOT EXISTS (
    SELECT 1 FROM public.frutall_direcciones_entrega
    WHERE cliente_id = auth.uid() AND activa AND predeterminada AND id <> v_id
  );
  IF v_predeterminada THEN
    UPDATE public.frutall_direcciones_entrega SET predeterminada=false, actualizado_en=pg_catalog.now()
    WHERE cliente_id=auth.uid() AND activa AND id <> v_id AND predeterminada;
  END IF;
  INSERT INTO public.frutall_direcciones_entrega
    (id, cliente_id, alias, direccion, codigo_postal, localidad, provincia, pais,
     indicaciones, predeterminada, activa, actualizado_en)
  VALUES (v_id, auth.uid(), pg_catalog.btrim(p_alias), pg_catalog.btrim(p_direccion),
    pg_catalog.btrim(COALESCE(p_codigo_postal, '')), pg_catalog.btrim(COALESCE(p_localidad, '')),
    pg_catalog.btrim(COALESCE(p_provincia, '')), COALESCE(NULLIF(pg_catalog.btrim(p_pais), ''), 'España'),
    pg_catalog.btrim(COALESCE(p_indicaciones, '')), v_predeterminada, true, pg_catalog.now())
  ON CONFLICT (id) DO UPDATE SET
    alias=EXCLUDED.alias, direccion=EXCLUDED.direccion, codigo_postal=EXCLUDED.codigo_postal,
    localidad=EXCLUDED.localidad, provincia=EXCLUDED.provincia, pais=EXCLUDED.pais,
    indicaciones=EXCLUDED.indicaciones, predeterminada=v_predeterminada, actualizado_en=pg_catalog.now();
  RETURN v_id;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.frutall_cuenta_direccion_eliminar(p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET row_security = off
AS $fn$
DECLARE v_rol text; v_default boolean; v_siguiente uuid;
BEGIN
  IF COALESCE(auth.role(), '') <> 'authenticated' OR auth.uid() IS NULL THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Autenticación requerida';
  END IF;
  SELECT pg_catalog.lower(pg_catalog.btrim(p.rol::text)) INTO v_rol
  FROM public.perfiles p WHERE p.id = auth.uid();
  IF v_rol IS DISTINCT FROM 'cliente' THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Solo el cliente puede gestionar sus direcciones';
  END IF;
  SELECT predeterminada INTO v_default FROM public.frutall_direcciones_entrega
  WHERE id=p_id AND cliente_id=auth.uid() AND activa FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='La dirección no existe o ya se eliminó'; END IF;
  UPDATE public.frutall_direcciones_entrega SET activa=false, predeterminada=false, actualizado_en=pg_catalog.now()
  WHERE id=p_id AND cliente_id=auth.uid();
  IF v_default THEN
    SELECT id INTO v_siguiente FROM public.frutall_direcciones_entrega
    WHERE cliente_id=auth.uid() AND activa ORDER BY created_at, id LIMIT 1;
    IF v_siguiente IS NOT NULL THEN
      UPDATE public.frutall_direcciones_entrega SET predeterminada=true, actualizado_en=pg_catalog.now()
      WHERE id=v_siguiente AND cliente_id=auth.uid();
    END IF;
  END IF;
  RETURN pg_catalog.jsonb_build_object('ok', true);
END;
$fn$;

-- Único punto de lectura administrativa: la ficha CRM de un cliente concreto.
CREATE OR REPLACE FUNCTION public.frutall_crm_datos_empresa_cliente(p_cliente_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET row_security = off
AS $fn$
DECLARE v_rol text; v_resultado jsonb;
BEGIN
  IF COALESCE(auth.role(), '') <> 'authenticated' OR auth.uid() IS NULL THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Autenticación requerida';
  END IF;
  SELECT pg_catalog.lower(pg_catalog.btrim(p.rol::text)) INTO v_rol
  FROM public.perfiles p WHERE p.id=auth.uid();
  IF v_rol IS NULL OR v_rol NOT IN ('admin','superadmin') THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Rol no autorizado para CRM';
  END IF;
  SELECT pg_catalog.jsonb_build_object(
    'nombre_fiscal', COALESCE(d.nombre_fiscal,p.empresa,''),
    'nombre_comercial', COALESCE(d.nombre_comercial,p.empresa,''),
    'nif_cif', COALESCE(d.nif_cif,p.cif,''),
    'direccion_fiscal', COALESCE(d.direccion_fiscal,p.direccion,''),
    'iban', COALESCE(d.iban,''),
    'direcciones', COALESCE((SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id',e.id,'alias',e.alias,'direccion',e.direccion,'codigo_postal',e.codigo_postal,
      'localidad',e.localidad,'provincia',e.provincia,'pais',e.pais,'indicaciones',e.indicaciones,
      'predeterminada',e.predeterminada)
      ORDER BY e.predeterminada DESC,e.created_at,e.id)
      FROM public.frutall_direcciones_entrega e WHERE e.cliente_id=p_cliente_id AND e.activa), '[]'::jsonb)
  ) INTO v_resultado
  FROM public.perfiles p
  LEFT JOIN public.frutall_datos_fiscales_clientes d ON d.cliente_id=p.id
  WHERE p.id=p_cliente_id AND p.rol::text='cliente';
  IF v_resultado IS NULL THEN RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Cliente inexistente'; END IF;
  RETURN v_resultado;
END;
$fn$;

-- Guardar en cada pedido el destino y los datos fiscales vigentes al formalizarlo.
ALTER TABLE public.pedidos
  ADD COLUMN IF NOT EXISTS direccion_entrega_id uuid,
  ADD COLUMN IF NOT EXISTS direccion_entrega_snapshot jsonb,
  ADD COLUMN IF NOT EXISTS datos_fiscales_snapshot jsonb;
DO $fk$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint WHERE conname='pedidos_direccion_entrega_id_fkey'
    AND conrelid='public.pedidos'::pg_catalog.regclass) THEN
    ALTER TABLE public.pedidos ADD CONSTRAINT pedidos_direccion_entrega_id_fkey
      FOREIGN KEY (direccion_entrega_id) REFERENCES public.frutall_direcciones_entrega(id) ON DELETE SET NULL;
  END IF;
END;
$fk$;

CREATE OR REPLACE FUNCTION public.frutall_crear_pedido_con_entrega(
  p_solicitud_id uuid, p_metodo_pago text, p_lineas jsonb,
  p_total_aceptado_cents bigint, p_direccion_entrega_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET row_security = off
AS $fn$
DECLARE
  v_user uuid := auth.uid(); v_rol text; v_direccion public.frutall_direcciones_entrega%ROWTYPE;
  v_fiscal jsonb; v_resultado jsonb; v_pedido uuid; v_ya_guardado uuid;
BEGIN
  IF COALESCE(auth.role(),'') <> 'authenticated' OR v_user IS NULL THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Autenticación requerida';
  END IF;
  SELECT pg_catalog.lower(pg_catalog.btrim(p.rol::text)) INTO v_rol
  FROM public.perfiles p WHERE p.id=v_user;
  IF v_rol IS DISTINCT FROM 'cliente' THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Solo el cliente puede formalizar pedidos';
  END IF;
  IF p_direccion_entrega_id IS NULL THEN
    SELECT * INTO v_direccion FROM public.frutall_direcciones_entrega
    WHERE cliente_id=v_user AND activa AND predeterminada FOR SHARE;
  ELSE
    SELECT * INTO v_direccion FROM public.frutall_direcciones_entrega
    WHERE id=p_direccion_entrega_id AND cliente_id=v_user AND activa FOR SHARE;
  END IF;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Selecciona una dirección de entrega activa'; END IF;
  SELECT pg_catalog.jsonb_build_object(
    'nombre_fiscal',COALESCE(d.nombre_fiscal,p.empresa,''),
    'nombre_comercial',COALESCE(d.nombre_comercial,p.empresa,''),
    'nif_cif',COALESCE(d.nif_cif,p.cif,''),
    'direccion_fiscal',COALESCE(d.direccion_fiscal,p.direccion,''))
  INTO v_fiscal FROM public.perfiles p
  LEFT JOIN public.frutall_datos_fiscales_clientes d ON d.cliente_id=p.id
  WHERE p.id=v_user AND p.rol::text='cliente';
  IF v_fiscal IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='No se encontraron los datos fiscales'; END IF;

  v_resultado := public.frutall_crear_pedido(p_solicitud_id,p_metodo_pago,p_lineas,p_total_aceptado_cents);
  IF v_resultado->>'ok' IS DISTINCT FROM 'true' THEN RETURN v_resultado; END IF;
  v_pedido := (v_resultado->>'pedido_id')::uuid;
  SELECT direccion_entrega_id INTO v_ya_guardado FROM public.pedidos WHERE id=v_pedido FOR UPDATE;
  IF v_ya_guardado IS NOT NULL AND v_ya_guardado IS DISTINCT FROM v_direccion.id THEN
    RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Este pedido ya se creó con otra dirección. Inicia un pedido nuevo para cambiar el destino.';
  END IF;
  IF v_ya_guardado IS NOT NULL THEN RETURN v_resultado; END IF;
  UPDATE public.pedidos SET
    direccion_entrega_id=v_direccion.id,
    direccion_entrega_snapshot=pg_catalog.jsonb_build_object(
      'alias',v_direccion.alias,'direccion',v_direccion.direccion,'codigo_postal',v_direccion.codigo_postal,
      'localidad',v_direccion.localidad,'provincia',v_direccion.provincia,'pais',v_direccion.pais,
      'indicaciones',v_direccion.indicaciones),
    datos_fiscales_snapshot=v_fiscal
  WHERE id=v_pedido;
  RETURN v_resultado;
END;
$fn$;

REVOKE ALL ON FUNCTION public.frutall_crear_pedido(uuid,text,jsonb,bigint) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.frutall_cuenta_empresa(),
  public.frutall_cuenta_empresa_guardar(text,text,text,text,text),
  public.frutall_cuenta_direccion_guardar(uuid,text,text,text,text,text,text,text,boolean),
  public.frutall_cuenta_direccion_eliminar(uuid),
  public.frutall_crm_datos_empresa_cliente(uuid),
  public.frutall_crear_pedido_con_entrega(uuid,text,jsonb,bigint,uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.frutall_cuenta_empresa(),
  public.frutall_cuenta_empresa_guardar(text,text,text,text,text),
  public.frutall_cuenta_direccion_guardar(uuid,text,text,text,text,text,text,text,boolean),
  public.frutall_cuenta_direccion_eliminar(uuid),
  public.frutall_crear_pedido_con_entrega(uuid,text,jsonb,bigint,uuid)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.frutall_crm_datos_empresa_cliente(uuid) TO authenticated;

COMMIT;
