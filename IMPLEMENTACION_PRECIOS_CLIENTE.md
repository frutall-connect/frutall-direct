# Precios personalizados por cliente

## Qué incorpora esta fase

- Un ajuste porcentual general por cliente, con vigencia y conservación del historial.
- Un precio exacto para un artículo vendible concreto, con unidad y periodo de vigencia.
- Prioridad del precio exacto sobre el porcentaje; en ausencia de ambos se usa la tarifa normal.
- La pantalla de gestión está en el CRM de clientes. Se abre desde «Precios para este cliente».
- El catálogo de productos y el carrito consultan el precio propio del cliente. El pedido vuelve a calcularlo en Supabase antes de guardarlo; el navegador no decide el importe.
- El precio y subtotal aceptados quedan guardados en la línea del pedido, por lo que un cambio futuro de reglas no modifica pedidos anteriores.

## Alcance del precio exacto

En la estructura actual se fija por artículo de venta (`productos.id`) y su unidad (`productos.unidad`). Si la app representa cada variedad o formato como un artículo distinto, se podrá fijar por separado. El código recibido no incluye el esquema inicial completo ni una relación de formato en la línea del pedido; por eso esta fase no inventa esos campos.

## Despliegue

La migración `supabase/migrations/20261205110000_precios_por_cliente.sql` es una propuesta para revisar y aplicar primero en un Supabase local o de pruebas. **No se ha aplicado a Supabase ni a producción.** No ejecutar sobre producción sin validar el esquema y el comportamiento en un entorno de pruebas.

La carpeta recibida no incluye dependencias instaladas ni el esquema inicial de `productos`, `perfiles`, `pedidos` y `lineas_pedido`. La instalación local de dependencias no terminó, así que esta copia aún no tiene una comprobación de compilación. No se ejecutaron pruebas.

## Catálogo maestro

Los CSV del catálogo están preparados aparte en la carpeta FRUTALL. Aún no se importan automáticamente en la app: antes hay que mapear sus categorías, nombres y tipos a las tablas existentes `categorias_producto`, `productos_base` y `variedades_producto`, cuyos DDL completos no vienen en el ZIP. Esta fase no altera el inventario existente ni añade artículos automáticamente.
