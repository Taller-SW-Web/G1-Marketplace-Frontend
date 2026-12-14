# Lighthouse H5 · FE #155

- **Fecha:** 2026-11-26T04:51:58.343Z
- **Commit:** `18cf3385a84b19f64eb47792ab0fc0ef9029e3af`
- **Base URL:** http://127.0.0.1:3106
- **Umbrales:** rendimiento ≥90, accesibilidad ≥90, buenas prácticas ≥90, SEO ≥90
- **Emulación:** móvil 390×844, DPR 3, throttling móvil de Lighthouse
- **Ejecución:** `npm run build && npm run start -- --port 3106` + `npm run lighthouse:h5`

| Ruta | Rendimiento | Accesibilidad | Buenas prácticas | SEO | Estado |
| --- | ---: | ---: | ---: | ---: | --- |
| inicio (`/`) | 95 | 100 | 100 | 100 | ✅ cumple |
| catalogo (`/catalogo`) | 88 | 100 | 100 | 100 | ❌ revisar |
| ficha (`/productos/producto-demostracion-4`) | 86 | 100 | 92 | 100 | ❌ revisar |

## Rutas por debajo del umbral

### catalogo (`/catalogo`)

- performance: 88 < 90

### ficha (`/productos/producto-demostracion-4`)

- performance: 86 < 90

Auditorías de accesibilidad con puntuación < 1:

- `label-content-name-mismatch`: Elements with visible text labels do not have matching accessible names. (0)

## Artefactos

- `lh-<ruta>.report.json` y `lh-<ruta>.report.html`: reporte completo.
- `capturas/<ruta>-movil.png`: captura de referencia del mismo corte.
- El run no acredita por sí solo el SHA desplegado en un entorno público; esa confirmación corresponde a Operaciones.
