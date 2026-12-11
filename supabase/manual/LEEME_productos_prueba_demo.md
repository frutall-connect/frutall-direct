# Lote de productos de prueba FRUTALL

## Qué incluye

- 10 productos basados en nombres y variedades del catálogo maestro.
- Cinco zonas/cámaras y diez ubicaciones internas identificadas con `DEMO-`.
- Tres productos marcados como de temporada.
- Tres ofertas activas durante siete días para probar el carrusel de portada.
- Precios mayoristas y existencias **solo orientativos**, para probar pantallas y flujos.
- `descripcion` marcada como `ARTÍCULO DEMO FRUTALL` para reconocerlos en administración.
- La imagen se toma de `variedades_producto.imagen_url` cuando existe.
- Un script de reversión limitado a estos IDs y ubicaciones.

No crea clientes, pedidos ni pagos. Los pedidos de prueba deben asociarse a una cuenta cliente de pruebas para no contaminar el historial/CRM de un cliente real ni simular un pago.

## Ejecución

En Supabase, abre **SQL Editor**, pega el contenido íntegro de `productos_prueba_demo.sql` y ejecútalo. El script valida el rol superadmin, comprueba los productos base, categorías y variedades antes de insertar, y finaliza con un resumen. Si algún nombre o categoría no coincide con los datos actuales, la transacción se revierte sin dejar un lote parcial.

Los productos, imágenes, precios y ofertas quedan disponibles para probar la app. La portada y el catálogo ahora exigen una sesión autenticada y el acceso de un cliente requiere autorización administrativa desde **Administración → Clientes y precios pactados → Cliente autorizado**. Ese mismo permiso habilita el checkout contra entrega.

El paquete también incluye los cuatro archivos de la app que bloquean la navegación de usuarios no autenticados o clientes pendientes de autorización y muestran el aviso de revisión. Cópialos conservando las carpetas, sube esos cambios a GitHub y espera el despliegue de Vercel. No hay migración nueva: el control aprovecha la RPC de autorización comercial ya instalada.

## Reversión

Ejecuta `quitar_productos_prueba_demo.sql`. Borra exclusivamente las tres ofertas de los diez IDs fijos de prueba, los diez productos y sus ubicaciones `DEMO-` que ya no estén asignadas. Si un producto ya está vinculado a pedido, regla de precio o picking, el script se detiene y conserva todo para evitar romper relaciones.

## Precios

Son cifras ficticias pero plausibles para pruebas de interfaz. No se han contrastado con una tarifa de proveedor del día y no deben utilizarse para vender.
