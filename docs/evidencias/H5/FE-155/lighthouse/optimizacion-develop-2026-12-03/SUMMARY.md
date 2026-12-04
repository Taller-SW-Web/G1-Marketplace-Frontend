# Lighthouse H5 · FE #155

- **Fecha:** 2026-12-03 23:38 (Lima)
- **Commit base:** `13d76c232208afe2eed4d6ff4a4079325bec5dd8`
- **Worktree:** con cambios locales sin commit
- **Base URL:** http://127.0.0.1:3106
- **Umbrales:** rendimiento ≥90, accesibilidad ≥90, buenas prácticas ≥90, SEO ≥90
- **Emulación:** móvil 390×844, DPR 3, throttling móvil de Lighthouse
- **Ejecución:** `npm run build && npm run start -- --port 3106` + `npm run lighthouse:h5`

| Ruta | Rendimiento | Accesibilidad | Buenas prácticas | SEO | Estado |
| --- | ---: | ---: | ---: | ---: | --- |
| inicio (`/`) | 95 | 100 | 96 | 100 | ✅ cumple |
| catalogo (`/catalogo`) | 99 | 100 | 96 | 100 | ✅ cumple |
| ficha (`/productos/producto-demostracion-4`) | 99 | 100 | 92 | 100 | ✅ cumple |

- **Base de trabajo:** `origin/develop` (`13d76c232208afe2eed4d6ff4a4079325bec5dd8`).
- **Regresión visual:** 6/6 (Inicio, Catálogo y Ficha en escritorio y móvil).

## Artefactos

- `lh-<ruta>.report.json` y `lh-<ruta>.report.html`: reporte completo.
- `capturas/<ruta>-movil.png`: captura de referencia del mismo corte.
- El run no acredita por sí solo el SHA desplegado en un entorno público; esa confirmación corresponde a Operaciones.
