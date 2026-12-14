# Lighthouse H5 · FE #155

- **Fecha:** 2026-12-04T02:38:28.419Z
- **Commit base:** `cee49260358252ab63bd59589503ab9743275877`
- **Worktree:** con cambios locales sin commit
- **Base URL:** http://127.0.0.1:3106
- **Umbrales:** rendimiento ≥90, accesibilidad ≥90, buenas prácticas ≥90, SEO ≥90
- **Emulación:** móvil 390×844, DPR 3, throttling móvil de Lighthouse
- **Ejecución:** `npm run build && npm run start -- --port 3106` + `npm run lighthouse:h5`

| Ruta | Rendimiento | Accesibilidad | Buenas prácticas | SEO | Estado |
| --- | ---: | ---: | ---: | ---: | --- |
| inicio (`/`) | 75 | 100 | 96 | 100 | ❌ revisar |
| catalogo (`/catalogo`) | 79 | 100 | 96 | 100 | ❌ revisar |
| ficha (`/productos/producto-demostracion-4`) | 87 | 100 | 96 | 100 | ❌ revisar |

## Rutas por debajo del umbral

### inicio (`/`)

- performance: 75 < 90

### catalogo (`/catalogo`)

- performance: 79 < 90

### ficha (`/productos/producto-demostracion-4`)

- performance: 87 < 90

Auditorías de accesibilidad con puntuación < 1:

- `label-content-name-mismatch`: Elements with visible text labels do not have matching accessible names. (0)

## Artefactos

- `lh-<ruta>.report.json` y `lh-<ruta>.report.html`: reporte completo.
- `capturas/<ruta>-movil.png`: captura de referencia del mismo corte.
- El run no acredita por sí solo el SHA desplegado en un entorno público; esa confirmación corresponde a Operaciones.
