# Lighthouse móvil · corte 2026-11-29

- **Entorno:** build de producción local, frontend `http://127.0.0.1:3106`, BFF local `MOCK` en puerto 10102. No se llamó a G6.
- **Versión:** Lighthouse 13.6.0; emulación móvil 390×844, DPR 3.
- **Resultados actuales:**

| Ruta | Rendimiento | Accesibilidad | Buenas prácticas | SEO |
| --- | ---: | ---: | ---: | ---: |
| Inicio `/` | 95 | 100 | 96 | 100 |
| Catálogo `/catalogo` | 68 | 100 | 96 | 100 |
| Ficha `/productos/producto-demostracion-4` | 87 | 100 | 96 | 100 |

- **Corrección realizada:** el reporte inicial de Ficha detectó contraste insuficiente en la etiqueta de oferta y el texto de disponibilidad. Se oscurecieron esos colores; la medición posterior subió accesibilidad de 97 a 100 y no reporta fallas de contraste.
- **Rendimiento pendiente:** Ficha queda en 87, con LCP 3,8 s y ahorro estimado de 48 KiB por JavaScript no utilizado. Catálogo obtuvo 68 en la medición más reciente, con TBT 1,2 s y tareas largas de layout; requiere repetir para descartar variabilidad del runner y, si se reproduce, optimizar.
- **Runner:** `scripts/lighthouse-h5.mjs` se atascó al pasar de Inicio a Catálogo. Las tres rutas se midieron directamente con el CLI y se guardaron los reportes JSON/HTML. En Windows, Lighthouse dejó los procesos activos tras escribir los reportes; cada proceso se interrumpió manualmente. No cuenta como salida limpia.
- **Artefactos:** cada ruta tiene `lh-<ruta>.report.json` y `.report.html`. `lh-ficha-precontrast.report.*` preserva la medición previa a la corrección de contraste. `capturas/inicio-movil.png` es una captura anterior a la corrección; la captura desktop del panel está en `../../H5/V-007-ficha/desktop-panel-fijo.png`.
- **Estado:** FE #155 sigue abierto: rendimiento aún bajo 90 en Catálogo y Ficha; falta corrida estable con cierre limpio y regresión visual completa.
