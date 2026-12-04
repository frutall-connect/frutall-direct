BEGIN;

-- Interruptor de base de datos: mientras exista esta restriccion ninguna fila puede tener la
-- modalidad tarjeta activa, de modo que frutall_crear_pedido y frutall_checkout_permitido
-- rechazan 'tarjeta' tambien ante una llamada directa a la RPC.
-- Se aplica DESPUES de 20261203123000_bloque_comercial_seguro.sql.
-- Para activar la tarjeta en el futuro:
--   ALTER TABLE public.frutall_condiciones_comerciales DROP CONSTRAINT frutall_tarjeta_desactivada;
ALTER TABLE public.frutall_condiciones_comerciales
  ADD CONSTRAINT frutall_tarjeta_desactivada CHECK (tarjeta = false);

COMMIT;
