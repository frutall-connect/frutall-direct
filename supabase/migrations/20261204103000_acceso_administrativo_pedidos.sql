BEGIN;

CREATE POLICY frutall_admin_select_pedidos
ON public.pedidos
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.perfiles AS p
        WHERE p.id = auth.uid()
          AND p.rol IN ('admin', 'superadmin')
    )
);

CREATE POLICY frutall_admin_select_lineas
ON public.lineas_pedido
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.perfiles AS p
        WHERE p.id = auth.uid()
          AND p.rol IN ('admin', 'superadmin')
    )
);

COMMIT;