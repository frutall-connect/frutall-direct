BEGIN;

-- This migration deliberately stops on an unreviewed schema or privilege path.
DO $preflight$
DECLARE
  r record;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = current_user AND (rolsuper OR rolbypassrls)) THEN
    RAISE EXCEPTION 'Commercial migration owner requires BYPASSRLS or SUPERUSER';
  END IF;
  FOR r IN
    SELECT * FROM (VALUES
      ('public.perfiles','SELECT,UPDATE'), ('public.productos','SELECT,UPDATE'),
      ('public.pedidos','SELECT,INSERT,UPDATE'), ('public.lineas_pedido','SELECT,INSERT,UPDATE')
    ) AS x(tabla,privilegios)
  LOOP
    -- has_table_privilege with a list means any; require each privilege separately.
    IF EXISTS (
      SELECT 1 FROM pg_catalog.unnest(pg_catalog.string_to_array(r.privilegios,',')) p
      WHERE NOT pg_catalog.has_table_privilege(current_user,r.tabla,p)
    ) THEN RAISE EXCEPTION 'Commercial function owner lacks privileges on %',r.tabla; END IF;
  END LOOP;
  IF NOT pg_catalog.has_schema_privilege(current_user,'auth','USAGE')
    OR pg_catalog.to_regprocedure('auth.uid()') IS NULL
    OR pg_catalog.to_regprocedure('auth.role()') IS NULL
    OR NOT pg_catalog.has_function_privilege(current_user,'auth.uid()','EXECUTE')
    OR NOT pg_catalog.has_function_privilege(current_user,'auth.role()','EXECUTE') THEN
    RAISE EXCEPTION 'Commercial function owner requires auth.uid() and auth.role()';
  END IF;
  FOR r IN
    SELECT * FROM (VALUES
      ('perfiles','id','uuid'), ('perfiles','empresa','text'),
      ('perfiles','contacto','text'), ('perfiles','telefono','text'),
      ('perfiles','direccion','text'), ('perfiles','cif','text'),
      ('pedidos','id','uuid'), ('pedidos','usuario_id','uuid'),
      ('pedidos','total','numeric'), ('pedidos','pagado','boolean'),
      ('pedidos','created_at','timestamp with time zone'),
      ('pedidos','checkout_attempt_id','uuid'), ('pedidos','checkout_snapshot','jsonb'),
      ('pedidos','checkout_total_cents','bigint'),
      ('lineas_pedido','pedido_id','uuid'), ('lineas_pedido','producto_id','uuid'),
      ('lineas_pedido','cantidad','integer'), ('lineas_pedido','nombre_producto','text'),
      ('lineas_pedido','precio','numeric'), ('lineas_pedido','subtotal','numeric'),
      ('productos','id','uuid'), ('productos','nombre','text'),
      ('productos','precio','numeric'), ('productos','disponible','boolean'),
      ('productos','disponible','boolean')
    ) AS c(tabla, columna, tipo)
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns c
      WHERE c.table_schema = 'public' AND c.table_name = r.tabla
        AND c.column_name = r.columna AND c.data_type = r.tipo
    ) THEN
      RAISE EXCEPTION 'Commercial schema incompatible: %.% must be %', r.tabla, r.columna, r.tipo;
    END IF;
  END LOOP;
  IF EXISTS (
    SELECT 1 FROM (VALUES ('perfiles','rol'), ('pedidos','estado'),
      ('pedidos','metodo_pago'), ('pedidos','stripe_session_id')) AS x(tabla,columna)
    WHERE NOT EXISTS (
      SELECT 1 FROM information_schema.columns c WHERE c.table_schema='public'
        AND c.table_name=x.tabla AND c.column_name=x.columna
        AND c.data_type IN ('text','character varying','USER-DEFINED')
    )
  ) THEN
    RAISE EXCEPTION 'Commercial schema incompatible: role, state, method or session type';
  END IF;
  IF EXISTS (
    SELECT 1 FROM (VALUES ('precio'),('subtotal')) x(columna)
    WHERE NOT EXISTS (
      SELECT 1 FROM information_schema.columns c WHERE c.table_schema='public'
        AND c.table_name='lineas_pedido' AND c.column_name=x.columna
        AND c.numeric_precision=10 AND c.numeric_scale=2
    )
  ) THEN
    RAISE EXCEPTION 'Commercial schema requires numeric(10,2) line amounts';
  END IF;
  IF pg_catalog.to_regprocedure('public.frutall_claim_checkout(uuid,uuid,text,uuid,text)') IS NULL
     OR pg_catalog.to_regprocedure('public.frutall_complete_checkout(uuid,uuid,uuid,text)') IS NULL THEN
    RAISE EXCEPTION 'Commercial migration requires the checkout RPCs';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_trigger t
    WHERE NOT t.tgisinternal AND t.tgenabled IN ('O','A')
      AND t.tgrelid IN ('public.perfiles'::pg_catalog.regclass,'public.productos'::pg_catalog.regclass,
        'public.pedidos'::pg_catalog.regclass,'public.lineas_pedido'::pg_catalog.regclass)
      AND t.tgname NOT IN (
        'trigger_proteger_roles_perfiles','frutall_validar_perfil_pedido_insert',
        'frutall_validar_perfil_pedido_update',
        'frutall_guard_checkout_metadata','frutall_lock_checkout_line_mutations',
        'frutall_guard_checkout_line_insert','frutall_guard_checkout_line_update',
        'frutall_guard_checkout_line_delete','frutall_lock_checkout_order_delete',
        'frutall_block_active_checkout_order_delete','frutall_block_checkout_line_truncate')
  ) THEN RAISE EXCEPTION 'Additional enabled triggers require a security review'; END IF;
  -- Allowed by name only if bound to the reviewed functions (reviewed definitions: 2026-12-03).
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_trigger t
    WHERE NOT t.tgisinternal AND t.tgenabled IN ('O','A')
      AND ((t.tgname IN ('frutall_validar_perfil_pedido_insert','frutall_validar_perfil_pedido_update')
            AND (t.tgrelid IS DISTINCT FROM 'public.pedidos'::pg_catalog.regclass
              OR t.tgfoid IS DISTINCT FROM pg_catalog.to_regprocedure('public.frutall_validar_perfil_pedido()')::pg_catalog.oid))
        OR (t.tgname = 'trigger_proteger_roles_perfiles'
            AND (t.tgrelid IS DISTINCT FROM 'public.perfiles'::pg_catalog.regclass
              OR t.tgfoid IS DISTINCT FROM pg_catalog.to_regprocedure('public.proteger_roles_perfiles()')::pg_catalog.oid)))
  ) THEN RAISE EXCEPTION 'Reviewed profile triggers are bound to unexpected functions'; END IF;
  IF EXISTS (
    SELECT 1 FROM (VALUES
      ('public.pedidos','frutall_guard_checkout_metadata','public.frutall_guard_checkout_metadata()'),
      ('public.lineas_pedido','frutall_lock_checkout_line_mutations','public.frutall_guard_checkout_line_mutation()'),
      ('public.lineas_pedido','frutall_guard_checkout_line_insert','public.frutall_guard_checkout_line_mutation()'),
      ('public.lineas_pedido','frutall_guard_checkout_line_update','public.frutall_guard_checkout_line_mutation()'),
      ('public.lineas_pedido','frutall_guard_checkout_line_delete','public.frutall_guard_checkout_line_mutation()')
    ) x(tabla,nombre,funcion)
    LEFT JOIN pg_catalog.pg_trigger t ON t.tgrelid=pg_catalog.to_regclass(x.tabla) AND t.tgname=x.nombre
    WHERE t.oid IS NULL OR t.tgenabled NOT IN ('O','A')
      OR t.tgfoid IS DISTINCT FROM pg_catalog.to_regprocedure(x.funcion)::oid
  ) THEN RAISE EXCEPTION 'Checkout guards missing or incompatible'; END IF;
END;
$preflight$;

CREATE TABLE public.frutall_condiciones_comerciales (
  cliente_id uuid PRIMARY KEY REFERENCES public.perfiles(id),
  autorizado boolean NOT NULL DEFAULT false,
  tarjeta boolean NOT NULL DEFAULT false,
  contra_entrega boolean NOT NULL DEFAULT false,
  aplazado boolean NOT NULL DEFAULT false,
  predeterminado text,
  CHECK (
    (predeterminado IS NULL AND NOT tarjeta AND NOT contra_entrega AND NOT aplazado)
    OR (predeterminado IS NOT NULL AND (
      (predeterminado = 'tarjeta' AND tarjeta)
      OR (predeterminado = 'contra_entrega' AND contra_entrega)
      OR (predeterminado = 'aplazado' AND aplazado)
    ))
  )
);

CREATE TABLE public.frutall_pedidos_validados (
  pedido_id uuid PRIMARY KEY REFERENCES public.pedidos(id) ON DELETE RESTRICT,
  usuario_id uuid NOT NULL REFERENCES public.perfiles(id),
  solicitud_id uuid NOT NULL,
  metodo_pago text NOT NULL CHECK (metodo_pago IN ('tarjeta','contra_entrega','aplazado')),
  solicitud jsonb NOT NULL,
  total_cents bigint NOT NULL CHECK (total_cents > 0 AND total_cents <= 9007199254740991),
  UNIQUE (usuario_id, solicitud_id)
);

REVOKE ALL ON public.frutall_condiciones_comerciales, public.frutall_pedidos_validados
  FROM PUBLIC, anon, authenticated, service_role;
ALTER TABLE public.frutall_condiciones_comerciales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.frutall_pedidos_validados ENABLE ROW LEVEL SECURITY;
DO $private_acl$
DECLARE r record; a record;
BEGIN
  FOR r IN SELECT unnest(ARRAY['public.frutall_condiciones_comerciales',
    'public.frutall_pedidos_validados']) AS tabla LOOP
    FOR a IN SELECT unnest(ARRAY['anon','authenticated','service_role']) AS rol LOOP
      IF pg_catalog.has_table_privilege(a.rol,r.tabla,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
        OR pg_catalog.has_any_column_privilege(a.rol,r.tabla,'SELECT,INSERT,UPDATE,REFERENCES') THEN
        RAISE EXCEPTION 'Unsafe inherited privilege on % for %',r.tabla,a.rol;
      END IF;
    END LOOP;
  END LOOP;
END;
$private_acl$;

-- Preserve existing authenticated commercial profile column grants, but not role/id updates.
DO $privileges$
DECLARE
  r record;
  saved_insert text[] := ARRAY[]::text[];
  saved_update text[] := ARRAY[]::text[];
  had_estado boolean;
  col text;
BEGIN
  FOREACH col IN ARRAY ARRAY['id','empresa','contacto','telefono','direccion','cif'] LOOP
    IF pg_catalog.has_column_privilege('authenticated','public.perfiles',col,'INSERT') THEN
      saved_insert := pg_catalog.array_append(saved_insert,col);
    END IF;
    IF col <> 'id' AND pg_catalog.has_column_privilege('authenticated','public.perfiles',col,'UPDATE') THEN
      saved_update := pg_catalog.array_append(saved_update,col);
    END IF;
  END LOOP;
  had_estado := pg_catalog.has_column_privilege('authenticated','public.pedidos','estado','UPDATE');
  REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.perfiles FROM PUBLIC, anon, authenticated;
  REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.pedidos, public.lineas_pedido FROM PUBLIC, anon, authenticated;
  FOR r IN
    SELECT c.relname, a.attname FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
    JOIN pg_catalog.pg_attribute a ON a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped
    WHERE n.nspname='public' AND c.relname IN ('perfiles','pedidos','lineas_pedido')
  LOOP
    EXECUTE pg_catalog.format('REVOKE INSERT (%I), UPDATE (%I), REFERENCES (%I) ON public.%I FROM PUBLIC, anon, authenticated',
      r.attname,r.attname,r.attname,r.relname);
  END LOOP;
  FOREACH col IN ARRAY saved_insert LOOP
    EXECUTE pg_catalog.format('GRANT INSERT (%I) ON public.perfiles TO authenticated',col);
  END LOOP;
  FOREACH col IN ARRAY saved_update LOOP
    EXECUTE pg_catalog.format('GRANT UPDATE (%I) ON public.perfiles TO authenticated',col);
  END LOOP;
  IF had_estado THEN GRANT UPDATE (estado) ON public.pedidos TO authenticated; END IF;
  FOR r IN
    SELECT c.relname, a.attname FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
    JOIN pg_catalog.pg_attribute a ON a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped
    WHERE n.nspname='public' AND c.relname IN ('perfiles','pedidos','lineas_pedido')
  LOOP
    IF pg_catalog.has_column_privilege('anon',pg_catalog.format('public.%I',r.relname),r.attname,'INSERT')
      OR pg_catalog.has_column_privilege('anon',pg_catalog.format('public.%I',r.relname),r.attname,'UPDATE')
      OR pg_catalog.has_column_privilege('anon',pg_catalog.format('public.%I',r.relname),r.attname,'REFERENCES')
      OR pg_catalog.has_column_privilege('authenticated',pg_catalog.format('public.%I',r.relname),r.attname,'REFERENCES')
      OR (r.relname IN ('pedidos','lineas_pedido') AND
          pg_catalog.has_column_privilege('authenticated',pg_catalog.format('public.%I',r.relname),r.attname,'INSERT'))
      OR (r.relname='lineas_pedido' AND
          pg_catalog.has_column_privilege('authenticated','public.lineas_pedido',r.attname,'UPDATE'))
      OR (r.relname='pedidos' AND r.attname <> 'estado' AND
          pg_catalog.has_column_privilege('authenticated','public.pedidos',r.attname,'UPDATE'))
      OR (r.relname='perfiles' AND r.attname NOT IN ('id','empresa','contacto','telefono','direccion','cif') AND
          pg_catalog.has_column_privilege('authenticated','public.perfiles',r.attname,'INSERT'))
      OR (r.relname='perfiles' AND r.attname NOT IN ('empresa','contacto','telefono','direccion','cif') AND
          pg_catalog.has_column_privilege('authenticated','public.perfiles',r.attname,'UPDATE'))
    THEN RAISE EXCEPTION 'Unsafe inherited column privilege on %.%',r.relname,r.attname;
    END IF;
  END LOOP;
  FOR r IN SELECT unnest(ARRAY['public.perfiles','public.pedidos','public.lineas_pedido']) AS tabla LOOP
    IF pg_catalog.has_table_privilege('authenticated',r.tabla,'DELETE,TRUNCATE,TRIGGER')
       OR pg_catalog.has_table_privilege('anon',r.tabla,'DELETE,TRUNCATE,TRIGGER') THEN
      RAISE EXCEPTION 'Unsafe inherited table privilege on %', r.tabla;
    END IF;
  END LOOP;
  -- Unknown callable definer functions can bypass both grants and RLS.
  FOR r IN
    SELECT n.nspname, p.proname, p.oid
    FROM pg_catalog.pg_proc p
    JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
    WHERE p.prosecdef AND n.nspname NOT IN ('pg_catalog','information_schema')
      -- Supabase's webhook helper returns trigger: PostgreSQL rejects direct calls (SQL or RPC)
      -- to trigger functions, so EXECUTE alone does not make it invocable. Verified here, fail closed.
      AND NOT (n.nspname='supabase_functions' AND p.proname='http_request'
        AND p.pronargs=0 AND p.prorettype='pg_catalog.trigger'::pg_catalog.regtype)
      AND ((pg_catalog.has_schema_privilege('authenticated',n.oid,'USAGE')
          AND pg_catalog.has_function_privilege('authenticated',p.oid,'EXECUTE'))
        OR (pg_catalog.has_schema_privilege('anon',n.oid,'USAGE')
          AND pg_catalog.has_function_privilege('anon',p.oid,'EXECUTE')))
  LOOP
    RAISE EXCEPTION 'Review callable SECURITY DEFINER function before commercial migration: %.% (%)',
      r.nspname,r.proname,r.oid::pg_catalog.regprocedure;
  END LOOP;
END;
$privileges$;

-- Reviewed 2026-12-03: the profile check applies to new orders and to owner changes only.
-- Payments (service role) and logistics transitions on an existing order must not depend on
-- the client's current profile, which the client may edit later.
CREATE OR REPLACE FUNCTION public.frutall_validar_perfil_pedido()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  v_perfil record;
  v_espacios constant text :=
    U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF';
BEGIN
  IF TG_RELID <> 'public.pedidos'::pg_catalog.regclass
    OR TG_LEVEL <> 'ROW'
    OR TG_WHEN <> 'BEFORE'
    OR TG_OP NOT IN ('INSERT', 'UPDATE')
  THEN
    RAISE EXCEPTION 'Contexto de trigger no permitido';
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.usuario_id IS NOT DISTINCT FROM OLD.usuario_id THEN
    RETURN NEW;
  END IF;

  SELECT perfil.empresa,
         perfil.contacto,
         perfil.telefono,
         perfil.direccion,
         perfil.cif
  INTO v_perfil
  FROM public.perfiles AS perfil
  WHERE perfil.id = NEW.usuario_id
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'FRUTALL_PERFIL_COMERCIAL_INCOMPLETO';
  END IF;

  IF COALESCE(pg_catalog.btrim(v_perfil.empresa, v_espacios), '') = ''
    OR COALESCE(pg_catalog.btrim(v_perfil.contacto, v_espacios), '') = ''
    OR COALESCE(pg_catalog.btrim(v_perfil.telefono, v_espacios), '') = ''
    OR COALESCE(pg_catalog.btrim(v_perfil.direccion, v_espacios), '') = ''
    OR COALESCE(pg_catalog.btrim(v_perfil.cif, v_espacios), '') = ''
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'FRUTALL_PERFIL_COMERCIAL_INCOMPLETO';
  END IF;

  RETURN NEW;
END;
$function$;

CREATE FUNCTION public.frutall_guard_perfil_comercial()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $fn$
BEGIN
  IF CURRENT_USER IN ('authenticated','anon') OR COALESCE(auth.role(),'') IN ('authenticated','anon') THEN
    IF auth.uid() IS NULL OR NEW.id IS DISTINCT FROM auth.uid() THEN
      RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Perfil ajeno';
    END IF;
    IF TG_OP='INSERT' THEN
      IF NEW.rol::text IS DISTINCT FROM 'cliente' THEN
        RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Rol de perfil no permitido';
      END IF;
    ELSIF NEW.id IS DISTINCT FROM OLD.id OR NEW.rol IS DISTINCT FROM OLD.rol THEN
      RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Rol de perfil protegido';
    END IF;
  END IF;
  RETURN NEW;
END;
$fn$;
CREATE TRIGGER frutall_guard_perfil_comercial BEFORE INSERT OR UPDATE ON public.perfiles
  FOR EACH ROW EXECUTE FUNCTION public.frutall_guard_perfil_comercial();
REVOKE ALL ON FUNCTION public.frutall_guard_perfil_comercial() FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.frutall_rol_comercial()
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $fn$
DECLARE v_rol text;
BEGIN
  IF COALESCE(auth.role(),'') <> 'authenticated' OR auth.uid() IS NULL THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Autenticación requerida';
  END IF;
  SELECT rol::text INTO v_rol FROM public.perfiles WHERE id=auth.uid() FOR SHARE;
  IF NOT FOUND OR v_rol IS NULL THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Perfil no autorizado';
  END IF;
  RETURN v_rol;
END;
$fn$;
REVOKE ALL ON FUNCTION public.frutall_rol_comercial() FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.frutall_guard_productos_comerciales()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $fn$
BEGIN
  IF COALESCE(auth.role(),'') <> 'service_role'
    AND public.frutall_rol_comercial() NOT IN ('admin','superadmin') THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Producto protegido';
  END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$fn$;
CREATE TRIGGER frutall_guard_productos_comerciales BEFORE INSERT OR UPDATE OR DELETE ON public.productos
  FOR EACH ROW EXECUTE FUNCTION public.frutall_guard_productos_comerciales();
REVOKE ALL ON FUNCTION public.frutall_guard_productos_comerciales() FROM PUBLIC, anon, authenticated, service_role;

-- View-owner privileges must not reopen direct INSERT paths.
CREATE FUNCTION public.frutall_deny_direct_comercial_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $fn$
BEGIN
  IF CURRENT_USER IN ('anon','authenticated') THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Creación directa no permitida';
  END IF;
  RETURN NEW;
END;
$fn$;
CREATE TRIGGER frutall_deny_direct_pedido_insert BEFORE INSERT ON public.pedidos
  FOR EACH ROW EXECUTE FUNCTION public.frutall_deny_direct_comercial_insert();
CREATE TRIGGER frutall_deny_direct_linea_insert BEFORE INSERT ON public.lineas_pedido
  FOR EACH ROW EXECUTE FUNCTION public.frutall_deny_direct_comercial_insert();
REVOKE ALL ON FUNCTION public.frutall_deny_direct_comercial_insert() FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.frutall_deny_direct_comercial_mutation()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $fn$
BEGIN
  IF CURRENT_USER IN ('anon','authenticated') THEN
    IF TG_TABLE_NAME='lineas_pedido' OR TG_OP='DELETE'
      OR (pg_catalog.to_jsonb(NEW)-'estado') IS DISTINCT FROM (pg_catalog.to_jsonb(OLD)-'estado') THEN
      RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Mutación directa protegida';
    END IF;
  END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$fn$;
CREATE TRIGGER frutall_deny_direct_pedido_mutation BEFORE UPDATE OR DELETE ON public.pedidos
  FOR EACH ROW EXECUTE FUNCTION public.frutall_deny_direct_comercial_mutation();
CREATE TRIGGER frutall_deny_direct_linea_mutation BEFORE UPDATE OR DELETE ON public.lineas_pedido
  FOR EACH ROW EXECUTE FUNCTION public.frutall_deny_direct_comercial_mutation();
REVOKE ALL ON FUNCTION public.frutall_deny_direct_comercial_mutation() FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.frutall_mis_modalidades()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $fn$
DECLARE c public.frutall_condiciones_comerciales%ROWTYPE;
BEGIN
  PERFORM public.frutall_rol_comercial();
  SELECT * INTO c FROM public.frutall_condiciones_comerciales WHERE cliente_id=auth.uid();
  RETURN pg_catalog.jsonb_build_object('autorizado',COALESCE(c.autorizado,false),
    'tarjeta',COALESCE(c.tarjeta,false),'contra_entrega',COALESCE(c.contra_entrega,false),
    'aplazado',COALESCE(c.aplazado,false),'predeterminado',c.predeterminado);
END;
$fn$;

CREATE FUNCTION public.frutall_clientes_comerciales()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $fn$
BEGIN
  IF public.frutall_rol_comercial() NOT IN ('admin','superadmin') THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Rol no autorizado';
  END IF;
  RETURN COALESCE((SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'id',p.id,'empresa',p.empresa,'contacto',p.contacto,'telefono',p.telefono,
    'direccion',p.direccion,'cif',p.cif,'email',pg_catalog.to_jsonb(p)->>'email',
    'autorizado',COALESCE(c.autorizado,false),'tarjeta',COALESCE(c.tarjeta,false),
    'contra_entrega',COALESCE(c.contra_entrega,false),'aplazado',COALESCE(c.aplazado,false),
    'predeterminado',c.predeterminado) ORDER BY p.id)
    FROM public.perfiles p LEFT JOIN public.frutall_condiciones_comerciales c ON c.cliente_id=p.id
    WHERE p.rol::text='cliente'), '[]'::jsonb);
END;
$fn$;

CREATE FUNCTION public.frutall_configurar_cliente(
  p_cliente_id uuid,p_autorizado boolean,p_tarjeta boolean,p_contra_entrega boolean,
  p_aplazado boolean,p_predeterminado text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $fn$
DECLARE c public.frutall_condiciones_comerciales%ROWTYPE;
BEGIN
  IF public.frutall_rol_comercial() NOT IN ('admin','superadmin') THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Rol no autorizado';
  END IF;
  IF p_cliente_id IS NULL OR p_autorizado IS NULL OR p_tarjeta IS NULL
    OR p_contra_entrega IS NULL OR p_aplazado IS NULL THEN
    RAISE EXCEPTION 'Condiciones incompletas';
  END IF;
  PERFORM 1 FROM public.perfiles WHERE id=p_cliente_id AND rol::text='cliente' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Cliente inexistente'; END IF;
  -- Existing checkout attempts remain valid; revocation blocks new attempts.
  PERFORM 1 FROM public.frutall_condiciones_comerciales
    WHERE cliente_id=p_cliente_id FOR UPDATE;
  IF p_autorizado AND p_predeterminado IS NULL AND p_contra_entrega THEN
    p_predeterminado := 'contra_entrega';
  END IF;
  IF NOT COALESCE((p_predeterminado IS NULL AND NOT p_tarjeta AND NOT p_contra_entrega AND NOT p_aplazado)
    OR (p_predeterminado='tarjeta' AND p_tarjeta)
    OR (p_predeterminado='contra_entrega' AND p_contra_entrega)
    OR (p_predeterminado='aplazado' AND p_aplazado),false) THEN
    RAISE EXCEPTION 'El predeterminado debe ser una modalidad activa, o null si no hay modalidades';
  END IF;
  INSERT INTO public.frutall_condiciones_comerciales
    VALUES (p_cliente_id,p_autorizado,p_tarjeta,p_contra_entrega,p_aplazado,p_predeterminado)
  ON CONFLICT (cliente_id) DO UPDATE SET autorizado=EXCLUDED.autorizado,
    tarjeta=EXCLUDED.tarjeta,contra_entrega=EXCLUDED.contra_entrega,
    aplazado=EXCLUDED.aplazado,predeterminado=EXCLUDED.predeterminado
  RETURNING * INTO c;
  RETURN pg_catalog.jsonb_build_object('autorizado',c.autorizado,'tarjeta',c.tarjeta,
    'contra_entrega',c.contra_entrega,'aplazado',c.aplazado,'predeterminado',c.predeterminado);
END;
$fn$;

CREATE FUNCTION public.frutall_crear_pedido(p_solicitud_id uuid,p_metodo_pago text,p_lineas jsonb,
  p_total_aceptado_cents bigint DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $fn$
DECLARE
  v_user uuid := auth.uid();
  v_line jsonb;
  v_producto uuid;
  v_cantidad numeric;
  v_solicitud jsonb;
  v_registro public.frutall_pedidos_validados%ROWTYPE;
  v_condiciones public.frutall_condiciones_comerciales%ROWTYPE;
  v_producto_row record;
  v_precio numeric;
  v_subtotal numeric;
  v_total numeric := 0;
  v_pedido uuid := pg_catalog.gen_random_uuid();
  v_preparadas jsonb := '[]'::jsonb;
  v_encontrado boolean;
  v_modalidad_ok boolean;
BEGIN
  PERFORM public.frutall_rol_comercial();
  IF p_solicitud_id IS NULL OR p_metodo_pago IS NULL
    OR p_metodo_pago NOT IN ('tarjeta','contra_entrega','aplazado')
    OR pg_catalog.jsonb_typeof(p_lineas) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Solicitud inválida';
  END IF;
  IF pg_catalog.jsonb_array_length(p_lineas) NOT BETWEEN 1 AND 500 THEN
    RAISE EXCEPTION 'Número de líneas inválido';
  END IF;
  FOR v_line IN SELECT value FROM pg_catalog.jsonb_array_elements(p_lineas) LOOP
    IF pg_catalog.jsonb_typeof(v_line) IS DISTINCT FROM 'object'
      OR (SELECT pg_catalog.count(*) FROM pg_catalog.jsonb_object_keys(v_line)) <> 2
      OR NOT (v_line ? 'producto_id' AND v_line ? 'cantidad')
      OR pg_catalog.jsonb_typeof(v_line->'producto_id') IS DISTINCT FROM 'string'
      OR pg_catalog.jsonb_typeof(v_line->'cantidad') IS DISTINCT FROM 'number'
      OR (v_line->>'producto_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      OR (v_line->>'cantidad') !~ '^[0-9]+$' THEN
      RAISE EXCEPTION 'Línea inválida: solo producto_id y cantidad entera';
    END IF;
    v_cantidad := (v_line->>'cantidad')::numeric;
    IF v_cantidad < 1 OR v_cantidad > 2147483647 THEN
      RAISE EXCEPTION 'Cantidad fuera de rango';
    END IF;
  END LOOP;
  IF EXISTS (
    SELECT 1 FROM pg_catalog.jsonb_array_elements(p_lineas) x
    GROUP BY (x->>'producto_id')::uuid HAVING pg_catalog.count(*) > 1
  ) THEN RAISE EXCEPTION 'Productos duplicados'; END IF;
  SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'producto_id',(x->>'producto_id')::uuid,'cantidad',(x->>'cantidad')::integer)
    ORDER BY (x->>'producto_id')::uuid)
  INTO v_solicitud FROM pg_catalog.jsonb_array_elements(p_lineas) x;
  v_solicitud := pg_catalog.jsonb_build_object('metodo_pago',p_metodo_pago,'lineas',v_solicitud);

  -- The checkout migration takes this lock before touching order lines.
  PERFORM pg_catalog.pg_advisory_xact_lock(1179790676,1128817492);
  SELECT * INTO v_registro FROM public.frutall_pedidos_validados
    WHERE usuario_id=v_user AND solicitud_id=p_solicitud_id;
  IF FOUND THEN
    IF v_registro.solicitud IS DISTINCT FROM v_solicitud THEN
      RAISE EXCEPTION 'La solicitud ya fue utilizada con otro contenido';
    END IF;
    IF p_total_aceptado_cents IS NOT NULL AND p_total_aceptado_cents IS DISTINCT FROM v_registro.total_cents THEN
      RETURN pg_catalog.jsonb_build_object('ok',false,'code','price_changed','total_cents',v_registro.total_cents);
    END IF;
    RETURN pg_catalog.jsonb_build_object('ok',true,'pedido_id',v_registro.pedido_id,'total_cents',v_registro.total_cents);
  END IF;
  PERFORM 1 FROM public.perfiles WHERE id=v_user
    AND NULLIF(pg_catalog.btrim(empresa),'') IS NOT NULL
    AND NULLIF(pg_catalog.btrim(contacto),'') IS NOT NULL
    AND NULLIF(pg_catalog.btrim(telefono),'') IS NOT NULL
    AND NULLIF(pg_catalog.btrim(direccion),'') IS NOT NULL
    AND NULLIF(pg_catalog.btrim(cif),'') IS NOT NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Perfil comercial incompleto'; END IF;
  SELECT * INTO v_condiciones FROM public.frutall_condiciones_comerciales
    WHERE cliente_id=v_user FOR SHARE;
  v_encontrado := FOUND;
  v_modalidad_ok := CASE p_metodo_pago
    WHEN 'tarjeta' THEN v_condiciones.tarjeta
    WHEN 'contra_entrega' THEN v_condiciones.contra_entrega
    WHEN 'aplazado' THEN v_condiciones.aplazado
    ELSE false END;
  IF NOT v_encontrado OR v_condiciones.autorizado IS NOT TRUE OR v_modalidad_ok IS NOT TRUE THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Modalidad no autorizada';
  END IF;
  FOR v_line IN SELECT value FROM pg_catalog.jsonb_array_elements(v_solicitud->'lineas')
    ORDER BY (value->>'producto_id')::uuid
  LOOP
    v_producto := (v_line->>'producto_id')::uuid;
    v_cantidad := (v_line->>'cantidad')::numeric;
    SELECT id,nombre,precio,disponible INTO v_producto_row FROM public.productos
      WHERE id=v_producto FOR SHARE;
    IF NOT FOUND OR v_producto_row.disponible IS DISTINCT FROM true
      OR v_producto_row.nombre IS NULL OR pg_catalog.btrim(v_producto_row.nombre)=''
      OR v_producto_row.precio IS NULL OR v_producto_row.precio::text IN ('NaN','Infinity','-Infinity')
      OR v_producto_row.precio <= 0 THEN
      RAISE EXCEPTION 'Producto no disponible o inválido';
    END IF;
    v_precio := pg_catalog.round(v_producto_row.precio*100);
    v_subtotal := v_precio*v_cantidad;
    IF v_precio < 1 OR v_precio > 9999999999 OR v_subtotal > 9999999999
      OR v_subtotal > 9007199254740991-v_total THEN
      RAISE EXCEPTION 'Importe fuera de rango';
    END IF;
    v_total := v_total+v_subtotal;
    v_preparadas := v_preparadas || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'producto_id',v_producto,'cantidad',v_cantidad,'nombre',v_producto_row.nombre,
      'precio',v_precio,'subtotal',v_subtotal));
  END LOOP;
  -- Nothing is persisted when the total differs from the amount the customer accepted.
  IF p_total_aceptado_cents IS NOT NULL AND p_total_aceptado_cents IS DISTINCT FROM v_total::bigint THEN
    RETURN pg_catalog.jsonb_build_object('ok',false,'code','price_changed','total_cents',v_total::bigint);
  END IF;
  INSERT INTO public.pedidos(id,usuario_id,metodo_pago,estado,pagado,total)
    VALUES (v_pedido,v_user,p_metodo_pago,'pendiente',false,v_total/100);
  FOR v_line IN SELECT value FROM pg_catalog.jsonb_array_elements(v_preparadas) LOOP
    INSERT INTO public.lineas_pedido(pedido_id,producto_id,nombre_producto,cantidad,precio,subtotal)
      VALUES (v_pedido,(v_line->>'producto_id')::uuid,v_line->>'nombre',
        (v_line->>'cantidad')::integer,(v_line->>'precio')::numeric/100,
        (v_line->>'subtotal')::numeric/100);
  END LOOP;
  INSERT INTO public.frutall_pedidos_validados(pedido_id,usuario_id,solicitud_id,metodo_pago,solicitud,total_cents)
    VALUES (v_pedido,v_user,p_solicitud_id,p_metodo_pago,v_solicitud,v_total::bigint);
  RETURN pg_catalog.jsonb_build_object('ok',true,'pedido_id',v_pedido,'total_cents',v_total::bigint);
END;
$fn$;

-- A validated order retains its original commercial authorization after subsequent
-- changes. Card checkout is the exception: initiation requires current permission.
CREATE FUNCTION public.frutall_es_preparable(
  p_pedido_id uuid,p_usuario_id uuid,p_metodo_pago text,p_pagado boolean,p_estado text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' SET row_security=off AS $fn$
  SELECT COALESCE(EXISTS (
    SELECT 1 FROM public.frutall_pedidos_validados v
    WHERE v.pedido_id=p_pedido_id AND v.usuario_id=p_usuario_id
      AND v.metodo_pago=p_metodo_pago
      AND ((p_metodo_pago IN ('contra_entrega','aplazado') AND p_estado IN ('pendiente','preparando'))
        OR (p_metodo_pago='tarjeta' AND p_pagado IS TRUE AND p_estado IN ('pagado','preparando')
          AND EXISTS (
            SELECT 1 FROM public.pedidos p WHERE p.id=p_pedido_id
              AND p.checkout_attempt_id IS NOT NULL AND p.checkout_snapshot IS NOT NULL
              AND p.checkout_total_cents > 0 AND p.checkout_total_cents <= 9007199254740991
              AND p.total=p.checkout_total_cents::numeric/100)))
  ),false);
$fn$;
REVOKE ALL ON FUNCTION public.frutall_es_preparable(uuid,uuid,text,boolean,text)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.frutall_checkout_permitido(p_pedido_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $fn$
BEGIN
  PERFORM public.frutall_rol_comercial();
  RETURN EXISTS (
    SELECT 1 FROM public.pedidos p
    JOIN public.frutall_pedidos_validados v ON v.pedido_id=p.id AND v.usuario_id=p.usuario_id
    JOIN public.frutall_condiciones_comerciales c ON c.cliente_id=p.usuario_id
    WHERE p.id=p_pedido_id AND p.usuario_id=auth.uid() AND p.metodo_pago::text='tarjeta'
      AND v.metodo_pago='tarjeta' AND p.estado::text='pendiente' AND p.pagado IS NOT TRUE
      AND ((c.autorizado AND c.tarjeta)
        OR (p.checkout_attempt_id IS NOT NULL AND p.stripe_session_id IS NOT NULL))
  );
END;
$fn$;

CREATE FUNCTION public.frutall_guard_pedido_comercial()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $fn$
DECLARE v_rol text;
BEGIN
  IF COALESCE(auth.role(),'') <> 'service_role' THEN
    IF NEW.usuario_id IS DISTINCT FROM OLD.usuario_id OR NEW.metodo_pago IS DISTINCT FROM OLD.metodo_pago
      OR NEW.pagado IS DISTINCT FROM OLD.pagado OR NEW.total IS DISTINCT FROM OLD.total
      OR NEW.id IS DISTINCT FROM OLD.id THEN
      RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Metadatos de pedido protegidos';
    END IF;
    IF NEW.estado IS DISTINCT FROM OLD.estado THEN
      v_rol := public.frutall_rol_comercial();
      IF v_rol NOT IN ('admin','superadmin','almacen') THEN
        RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Rol no autorizado';
      END IF;
      IF NEW.estado::text NOT IN ('preparando','enviado','entregado','cancelado') THEN
        RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Transición de estado no permitida';
      END IF;
    END IF;
  END IF;
  IF NEW.estado IS DISTINCT FROM OLD.estado AND NEW.estado::text IN ('preparando','enviado','entregado') THEN
    -- Test the NEW method and payment, but the prior logistical state must itself
    -- be preparable; later transitions continue from preparing or sent.
    IF NOT EXISTS (
      SELECT 1 FROM public.frutall_pedidos_validados v
      WHERE v.pedido_id=NEW.id AND v.usuario_id=NEW.usuario_id AND v.metodo_pago=NEW.metodo_pago::text
        AND (v.metodo_pago IN ('contra_entrega','aplazado')
          OR (v.metodo_pago='tarjeta' AND NEW.pagado IS TRUE))
    ) OR NOT public.frutall_es_preparable(
      NEW.id,NEW.usuario_id,NEW.metodo_pago::text,NEW.pagado,'preparando') OR NOT (
      (NEW.estado::text='preparando' AND public.frutall_es_preparable(
        NEW.id,NEW.usuario_id,NEW.metodo_pago::text,NEW.pagado,OLD.estado::text))
      OR (NEW.estado::text='enviado' AND OLD.estado::text='preparando')
      OR (NEW.estado::text='entregado' AND OLD.estado::text='enviado')
    ) THEN
      RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Pedido no autorizado para transición logística';
    END IF;
  END IF;
  RETURN NEW;
END;
$fn$;
CREATE TRIGGER frutall_guard_pedido_comercial BEFORE UPDATE ON public.pedidos
  FOR EACH ROW EXECUTE FUNCTION public.frutall_guard_pedido_comercial();
REVOKE ALL ON FUNCTION public.frutall_guard_pedido_comercial() FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.frutall_guard_checkout_comercial()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $fn$
BEGIN
  IF NEW.checkout_attempt_id IS NOT NULL
    AND NEW.checkout_attempt_id IS DISTINCT FROM OLD.checkout_attempt_id THEN
    IF pg_catalog.jsonb_typeof(NEW.checkout_snapshot) IS DISTINCT FROM 'array'
      OR NEW.checkout_total_cents IS NULL OR NEW.checkout_total_cents <= 0 THEN
      RAISE EXCEPTION 'Checkout sin snapshot válido';
    END IF;
    PERFORM 1 FROM public.frutall_pedidos_validados v
      JOIN public.frutall_condiciones_comerciales c ON c.cliente_id=v.usuario_id
      WHERE v.pedido_id=NEW.id AND v.usuario_id=NEW.usuario_id
        AND v.metodo_pago='tarjeta' AND NEW.metodo_pago::text='tarjeta'
        AND NEW.estado::text='pendiente' AND NEW.pagado IS NOT TRUE
        AND c.autorizado AND c.tarjeta AND v.total_cents=NEW.checkout_total_cents
        AND NEW.total=NEW.checkout_total_cents::numeric/100 FOR SHARE OF c;
    IF NOT FOUND THEN
      RAISE EXCEPTION USING ERRCODE='42501',
        MESSAGE='Checkout no autorizado o precio cambiado; cree un pedido nuevo';
    END IF;
    IF pg_catalog.jsonb_array_length(NEW.checkout_snapshot) <> (
      SELECT pg_catalog.count(*) FROM public.lineas_pedido WHERE pedido_id=NEW.id
    ) OR EXISTS (
      SELECT 1 FROM public.lineas_pedido l WHERE l.pedido_id=NEW.id AND NOT EXISTS (
        SELECT 1 FROM pg_catalog.jsonb_array_elements(NEW.checkout_snapshot) x
        WHERE x->>'product_id'=l.producto_id::text AND x->>'quantity'=l.cantidad::text
          AND x->>'unit_amount'=(l.precio*100)::bigint::text
      )
    ) THEN
      RAISE EXCEPTION 'Los precios o líneas cambiaron; cree un pedido nuevo';
    END IF;
  END IF;
  RETURN NEW;
END;
$fn$;
CREATE TRIGGER frutall_guard_checkout_comercial BEFORE UPDATE ON public.pedidos
  FOR EACH ROW EXECUTE FUNCTION public.frutall_guard_checkout_comercial();
REVOKE ALL ON FUNCTION public.frutall_guard_checkout_comercial() FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.frutall_guard_lineas_comerciales()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $fn$
DECLARE v_pedido uuid;
BEGIN
  IF TG_OP='INSERT' THEN v_pedido := NEW.pedido_id; ELSE v_pedido := OLD.pedido_id; END IF;
  IF EXISTS (SELECT 1 FROM public.frutall_pedidos_validados WHERE pedido_id=v_pedido)
    OR (TG_OP='UPDATE' AND EXISTS (
      SELECT 1 FROM public.frutall_pedidos_validados WHERE pedido_id=NEW.pedido_id)) THEN
    IF TG_OP <> 'UPDATE' OR COALESCE(auth.role(),'') <> 'service_role'
      OR NEW.pedido_id IS DISTINCT FROM OLD.pedido_id
      OR NEW.producto_id IS DISTINCT FROM OLD.producto_id
      OR NEW.nombre_producto IS DISTINCT FROM OLD.nombre_producto
      OR NEW.cantidad IS DISTINCT FROM OLD.cantidad THEN
      RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Líneas comerciales protegidas';
    END IF;
  END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$fn$;
CREATE TRIGGER frutall_guard_lineas_comerciales BEFORE INSERT OR UPDATE OR DELETE ON public.lineas_pedido
  FOR EACH ROW EXECUTE FUNCTION public.frutall_guard_lineas_comerciales();
REVOKE ALL ON FUNCTION public.frutall_guard_lineas_comerciales() FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.frutall_pedido_notificable(p_pedido_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $fn$
DECLARE v_result jsonb;
BEGIN
  PERFORM public.frutall_rol_comercial();
  SELECT pg_catalog.jsonb_build_object('pedido_id',p.id,
    'total_cents',CASE WHEN v.metodo_pago='tarjeta' THEN p.checkout_total_cents ELSE v.total_cents END,
    'metodo_pago',v.metodo_pago)
  INTO v_result
  FROM public.pedidos p JOIN public.frutall_pedidos_validados v ON v.pedido_id=p.id
  WHERE p.id=p_pedido_id AND p.usuario_id=auth.uid()
    AND public.frutall_es_preparable(p.id,p.usuario_id,p.metodo_pago::text,p.pagado,p.estado::text);
  RETURN v_result;
END;
$fn$;

CREATE FUNCTION public.frutall_pedidos_preparables()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $fn$
BEGIN
  IF public.frutall_rol_comercial() NOT IN ('admin','superadmin','almacen') THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Rol no autorizado';
  END IF;
  RETURN COALESCE((SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'id',p.id,'created_at',p.created_at,'estado',p.estado,'total',p.total,
    'metodo_pago',p.metodo_pago,'pagado',p.pagado,
    'lineas_pedido',COALESCE((SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'nombre_producto',l.nombre_producto,'cantidad',l.cantidad,'subtotal',l.subtotal)
      ORDER BY l.producto_id)
      FROM public.lineas_pedido l WHERE l.pedido_id=p.id),'[]'::jsonb))
    ORDER BY p.created_at DESC,p.id)
    FROM public.pedidos p
    WHERE public.frutall_es_preparable(p.id,p.usuario_id,p.metodo_pago::text,p.pagado,p.estado::text)
  ),'[]'::jsonb);
END;
$fn$;

CREATE FUNCTION public.frutall_picking_autorizado()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $fn$
BEGIN
  IF public.frutall_rol_comercial() NOT IN ('admin','superadmin','almacen') THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Rol no autorizado';
  END IF;
  -- Location data is intentionally not read here; the client resolves it by producto_id.
  IF EXISTS (
    SELECT 1 FROM public.pedidos p
    JOIN public.lineas_pedido l ON l.pedido_id=p.id
    WHERE public.frutall_es_preparable(p.id,p.usuario_id,p.metodo_pago::text,p.pagado,p.estado::text)
    GROUP BY l.producto_id,l.nombre_producto
    HAVING pg_catalog.sum(l.cantidad::numeric)>9007199254740991
  ) THEN RAISE EXCEPTION 'Cantidad de picking fuera de rango'; END IF;
  RETURN COALESCE((SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'producto_id',x.producto_id,'nombre',x.nombre,'cantidad',x.cantidad)
    ORDER BY x.nombre,x.producto_id)
    FROM (
      SELECT l.producto_id, l.nombre_producto AS nombre,
        pg_catalog.sum(l.cantidad::numeric) AS cantidad
      FROM public.pedidos p
      JOIN public.lineas_pedido l ON l.pedido_id=p.id
      WHERE public.frutall_es_preparable(p.id,p.usuario_id,p.metodo_pago::text,p.pagado,p.estado::text)
      GROUP BY l.producto_id,l.nombre_producto
    ) x),'[]'::jsonb);
END;
$fn$;

-- Logistic/financial state trace: written by a trigger in the same transaction as the change.
-- No client role has any privilege on the table; reads go through frutall_historial_pedido().
CREATE TABLE public.frutall_pedido_estados_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  secuencia bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  pedido_id uuid NOT NULL REFERENCES public.pedidos(id) ON DELETE RESTRICT,
  estado_anterior text,
  estado_nuevo text,
  usuario_id uuid,
  creado_en timestamptz NOT NULL DEFAULT pg_catalog.now()
);
CREATE INDEX frutall_pedido_estados_log_pedido_idx
  ON public.frutall_pedido_estados_log (pedido_id, secuencia);
REVOKE ALL ON public.frutall_pedido_estados_log FROM PUBLIC, anon, authenticated, service_role;
DO $log_seq$
BEGIN
  EXECUTE pg_catalog.format('REVOKE ALL ON SEQUENCE %s FROM PUBLIC, anon, authenticated, service_role',
    pg_catalog.pg_get_serial_sequence('public.frutall_pedido_estados_log','secuencia'));
END;
$log_seq$;
ALTER TABLE public.frutall_pedido_estados_log ENABLE ROW LEVEL SECURITY;
DO $log_acl$
DECLARE a text;
BEGIN
  FOREACH a IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
    IF pg_catalog.has_table_privilege(a,'public.frutall_pedido_estados_log','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
      OR pg_catalog.has_any_column_privilege(a,'public.frutall_pedido_estados_log','SELECT,INSERT,UPDATE,REFERENCES') THEN
      RAISE EXCEPTION 'Unsafe inherited privilege on state log for %',a;
    END IF;
  END LOOP;
END;
$log_acl$;

-- usuario_id is NULL when the change comes from the server itself (service role, e.g. payment webhook).
CREATE FUNCTION public.frutall_registrar_cambio_estado()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $fn$
BEGIN
  INSERT INTO public.frutall_pedido_estados_log (pedido_id,estado_anterior,estado_nuevo,usuario_id)
  VALUES (NEW.id,OLD.estado::text,NEW.estado::text,auth.uid());
  RETURN NULL;
END;
$fn$;
CREATE TRIGGER frutall_log_cambio_estado AFTER UPDATE OF estado ON public.pedidos
  FOR EACH ROW WHEN (OLD.estado IS DISTINCT FROM NEW.estado)
  EXECUTE FUNCTION public.frutall_registrar_cambio_estado();
REVOKE ALL ON FUNCTION public.frutall_registrar_cambio_estado() FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.frutall_historial_pedido(p_pedido_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $fn$
BEGIN
  IF public.frutall_rol_comercial() NOT IN ('admin','superadmin','almacen') THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Rol no autorizado';
  END IF;
  RETURN COALESCE((SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'estado_anterior',g.estado_anterior,'estado_nuevo',g.estado_nuevo,
    'responsable_id',g.usuario_id,'responsable',pf.contacto,'creado_en',g.creado_en)
    ORDER BY g.secuencia)
    FROM public.frutall_pedido_estados_log g
    LEFT JOIN public.perfiles pf ON pf.id=g.usuario_id
    WHERE g.pedido_id=p_pedido_id),'[]'::jsonb);
END;
$fn$;

-- Staff transitions go through this RPC: pedidos has no UPDATE policy for authenticated, so a direct
-- client UPDATE cannot succeed. The BEFORE UPDATE guards still run and re-check role and transition.
CREATE FUNCTION public.frutall_cambiar_estado_pedido(p_pedido_id uuid, p_estado text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=off AS $fn$
DECLARE v_filas integer;
BEGIN
  IF public.frutall_rol_comercial() NOT IN ('admin','superadmin','almacen') THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Rol no autorizado';
  END IF;
  IF p_pedido_id IS NULL OR p_estado IS NULL
    OR p_estado NOT IN ('preparando','enviado','entregado','cancelado') THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Transición de estado no permitida';
  END IF;
  EXECUTE pg_catalog.format('UPDATE public.pedidos SET estado=%L WHERE id=$1',p_estado) USING p_pedido_id;
  GET DIAGNOSTICS v_filas = ROW_COUNT;
  IF v_filas <> 1 THEN RAISE EXCEPTION 'Pedido no encontrado'; END IF;
  RETURN pg_catalog.jsonb_build_object('ok',true,'estado',p_estado);
END;
$fn$;

REVOKE ALL ON FUNCTION public.frutall_mis_modalidades(),
  public.frutall_historial_pedido(uuid),
  public.frutall_cambiar_estado_pedido(uuid,text),
  public.frutall_clientes_comerciales(),
  public.frutall_configurar_cliente(uuid,boolean,boolean,boolean,boolean,text),
  public.frutall_crear_pedido(uuid,text,jsonb,bigint),
  public.frutall_checkout_permitido(uuid),
  public.frutall_pedido_notificable(uuid),
  public.frutall_pedidos_preparables(),
  public.frutall_picking_autorizado()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.frutall_mis_modalidades(),
  public.frutall_historial_pedido(uuid),
  public.frutall_cambiar_estado_pedido(uuid,text),
  public.frutall_clientes_comerciales(),
  public.frutall_configurar_cliente(uuid,boolean,boolean,boolean,boolean,text),
  public.frutall_crear_pedido(uuid,text,jsonb,bigint),
  public.frutall_checkout_permitido(uuid),
  public.frutall_pedido_notificable(uuid),
  public.frutall_pedidos_preparables(),
  public.frutall_picking_autorizado() TO authenticated;

-- Isolated verification only (never against production):
-- * Apply prior migrations and this file to a disposable database with fixture roles.
--   Check all preflights and inspect inherited ACLs and existing privileged profiles.
-- * Exercise anon, client, another client, admin, superadmin and almacen JWTs.
--   Try forged profile roles, direct table/view writes and alternate SECURITY DEFINER RPCs.
-- * Test missing commercial data, all payment settings, extra JSON keys, malformed UUIDs,
--   duplicate products, integer/amount boundaries, unavailable products and price changes.
-- * Race identical and different payloads for one request UUID; assert one order at most.
-- * Race card revocation with first checkout claim and retry of a prior attempt.
--   New attempts must fail after revocation; an existing session may finish.
-- * Test historical/unpaid/paid orders and every logistics transition, including forged
--   NEW.pagado and NEW.metodo_pago. Compare picking, panel and owner notification.
-- * Exercise the unchanged checkout claim/complete and signed webhook through a Stripe
--   simulator, including price changes, retries, pending sessions and duplicate events.
COMMIT;
