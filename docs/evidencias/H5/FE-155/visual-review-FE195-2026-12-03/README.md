# Revisión visual de la última versión — 03/12/2026

- **Código de las vistas:** `origin/main`, merge FE #195, commit `cee49260358252ab63bd59589503ab9743275877` (27/11/2026). Es el último corte con el rediseño de Jim disponible en este checkout.
- **Rutas capturadas:** Inicio, Catálogo y Ficha, en escritorio y móvil; panel comercial fijo, CTA móvil fija y visor de zoom en ambos tamaños.
- **Entorno de datos:** BFF local MOCK; la tarjeta promocional muestra S/ 101.92 y la Ficha con variantes S/ 299.90. Los productos relacionados también son de demostración. Las imágenes remotas de fixtures se sustituyeron por SVG determinista solo para que las capturas no dependan de red. No se llamó a G6.
- **Diseño de Jim preservado:** no se rehizo landing, Catálogo ni las tarjetas. Las capturas muestran el diseño de FE #195.
- **Ajuste para esta revisión:** en el checkout FE #195 se elevó la especificidad del selector del logo para evitar que una regla global lo recortara. La captura refleja ese arreglo visual.

## Revisión aprobada por Jim — 03/12/2026

1. Panel comercial en columna derecha y `position: sticky` en escritorio.
2. Acción de compra fija al borde inferior en móvil.
3. “Elegir opciones” se mantiene en una línea en las tarjetas móviles.
4. En Catálogo, el precio vigente se muestra junto al anterior tachado; se agregan insignias de descuento, “Oferta vigente” y “Compra online”. No se promete entrega rápida porque el contrato no informa plazos de despacho.
5. En Ficha, el precio anterior acompaña al vigente, y las opciones de color/talla se presentan en grupos más claros. Se retiró debajo de la galería el contador y los botones anterior/siguiente; quedan las miniaturas y el visor ampliado para cambiar de imagen.
6. Visor con controles de zoom, navegación por teclado y desplazamiento de la foto ampliada en escritorio.
7. En tarjetas relacionadas, precio informado cuando existe y etiqueta “Precio por confirmar” cuando no llega precio.

La organización del panel y el visor provienen de los cambios H5/FE #146 e integración FE #195; este paquete actualiza las capturas para revisar el corte correcto. Los precios y disponibilidad visibles aquí son MOCK. Los cambios de esta ronda están en la rama local `feat/ficha-accesibilidad-gateway`, basada en FE #195.
