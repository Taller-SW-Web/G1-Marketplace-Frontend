# UX-015 / FE #155 — medición estable

- Fecha: 2026-12-03
- Build local de producción (`next build --webpack`), BFF local MOCK en `127.0.0.1:10100`; emulación móvil Lighthouse 390×844, DPR 3. No se llamó a G6.
- El runner ahora valida que cada ruta represente la página esperada, espera a que se escriban JSON y HTML, cierra el árbol Lighthouse/Chrome que quedaba activo y termina con código de salida normal.
- Se hicieron dos corridas completas consecutivas. Ambas finalizaron correctamente (código 0). El runner visual también termina limpiamente en 24,2 s; sus seis casos dejaron cuatro aprobados y dos diferencias de snapshot pendientes de revisión.

| Corrida | Inicio | Catálogo | Ficha | Accesibilidad (todas) | Buenas prácticas / SEO |
| --- | ---: | ---: | ---: | ---: | --- |
| 1 | 95 | 91 | 100 | 100 | ≥92 / 100 |
| 2 | 97 | 90 | 100 | 100 | ≥92 / 100 |

Las tres rutas cumplen rendimiento ≥90 y accesibilidad ≥90 en ambas corridas. Los JSON y HTML por ruta están en `run1/` y `run2/`; las capturas móviles de la primera corrida están en `run1/capturas/`.

## Cambios incluidos

- Las imágenes de producto MOCK de `placehold.co` usan un SVG local equivalente para que el candidato LCP no dependa de una URL externa inaccesible en el entorno de prueba. Los datos e imágenes reales no cambian.
- El runner comprueba un selector de contenido por ruta, evitando certificar pantallas de error como páginas válidas.
- La regresión visual usa recomendaciones MOCK válidas y deterministas, incluidas sus imágenes, para cubrir el render de tarjetas de F-015.

## Regresión visual

Inicio móvil, Catálogo en escritorio/móvil y Ficha (pantalla principal y visor de escritorio) pasan. Queda Inicio escritorio contra un snapshot previo al hero actual, y visor móvil con una diferencia de 4% frente al snapshot. Las referencias no se han sobrescrito mientras Jim revisa el paquete visual.
