# FE #145 · Legibilidad de las acciones en Catálogo V-006

Con el minicarrito visible a 1440 px, las tarjetas de la grilla dejaban parte de «Agregar al carrito» y «Elegir opciones» fuera de sus controles. La regla de la tarjeta ahora permite que la etiqueta se reparta en varias líneas. Favoritos conserva su control separado.

| Evidencia | Entorno | Resultado |
| --- | --- | --- |
| [Antes a 1440 px](preview-antes-1440.png) | Preview REAL de `97ca856` | Etiquetas recortadas con minicarrito visible. Entrada 22 cargó precio S/ 79.90 e inventario `AVAILABLE` para `ADI-ENT22-AZU-M`. |
| [Después a 1440 px](local-despues-1440.png) | Chromium y build local de producción, código `67892a3`, datos MOCK | Ambas etiquetas caben dentro de los controles con el minicarrito visible. |
| [Después a 390 px](local-despues-390.png) | Mismo build con datos MOCK | Etiquetas completas, botón de favorito separado y grilla sin scroll horizontal. |

En el build local pasaron 52 pruebas focales de componentes y servicios, y dos recorridos Chromium. Los recorridos comprobaron el ancho de las etiquetas, la oferta simulada del 15 %, el guardado y retiro simulado de favoritos, la disponibilidad antes de habilitar compra rápida, los filtros, el vacío y la recuperación de un 503 simulado.

La corrida REAL del Preview acredita el defecto y el positivo de Entrada 22 en el corte previo. Request IDs de precio `34804a1c-9a44-4133-ae0f-9d73286d6809` y stock `1f6817ea-3cdd-45c6-bf44-b8c7147a3a01`. El recorrido de reemplazo de 503 se simuló en el navegador, con reintento `200 REAL` `262dd025-b894-4f8a-9fe6-b0eb9e58a8be`. Se reutiliza la revisión y evidencia anterior del control comercial de [FE #231](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/pull/231).

Queda revisar el corte de la corrección en el Preview de esta PR. [Seguimiento FE #145](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/issues/145)
