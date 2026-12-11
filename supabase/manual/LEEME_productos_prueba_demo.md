# Lote de productos de prueba FRUTALL

## Qué incluye

- 10 productos del catálogo maestro. Primero reutiliza artículos sin precio/stock; solo crea uno nuevo si aún no hay artículo para esa base y existe una variedad libre.
- Cinco zonas/cámaras y diez ubicaciones internas identificadas con `DEMO-`.
- Tres productos marcados como de temporada.
- Tres ofertas activas durante siete días para probar el carrusel de portada.
- Precios mayoristas y existencias **solo orientativos**, para probar pantallas y flujos.
- `descripcion` marcada como `ARTÍCULO DEMO FRUTALL` para reconocerlos en administración.
- La imagen se toma de `variedades_producto.imagen_url` cuando existe.
- Un respaldo privado de los valores modificados y un script de reversión.

No crea clientes, pedidos ni pagos. Los pedidos de prueba deben asociarse a una cuenta cliente de pruebas para no contaminar el historial/CRM de un cliente real ni simular un pago.

## Ejecución

En Supabase, abre **SQL Editor**, pega el contenido íntegro de `productos_prueba_demo.sql` y ejecútalo. El script valida el rol superadmin, comprueba las bases y categorías, evita duplicar variedades y guarda una copia privada de los valores originales de cualquier producto que complete. Si alguna base no tiene una fila pendiente ni una variedad libre, la transacción se revierte sin dejar cambios parciales.

Los productos, imágenes, precios y ofertas quedan disponibles para probar la app. La portada y el catálogo ahora exigen una sesión autenticada y el acceso de un cliente requiere autorización administrativa desde **Administración → Clientes y precios pactados → Cliente autorizado**. Ese mismo permiso habilita el checkout contra entrega.

El paquete también incluye los cuatro archivos de la app que bloquean la navegación de usuarios no autenticados o clientes pendientes de autorización y muestran el aviso de revisión. Cópialos conservando las carpetas, sube esos cambios a GitHub y espera el despliegue de Vercel. No hay migración nueva: el control aprovecha la RPC de autorización comercial ya instalada.

## Reversión

Ejecuta `quitar_productos_prueba_demo.sql`. Elimina solo las tres ofertas DEMO, restaura los campos originales de los productos reutilizados, elimina los productos creados solo para la demo y borra las ubicaciones `DEMO-` que ya no estén asignadas. Si los productos DEMO se usaron en pedidos o picking, el script se detiene; primero habrá que eliminar esos pedidos de prueba.

## Precios

Son cifras ficticias pero plausibles para pruebas de interfaz. No se han contrastado con una tarifa de proveedor del día y no deben utilizarse para vender.
