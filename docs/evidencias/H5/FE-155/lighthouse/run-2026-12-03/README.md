# Diagnóstico UX-015 / FE #155 — 2026-12-03

Esta primera medición fue reemplazada por dos corridas estables con el runner corregido: [ver resultados](../run-2026-12-03-stable/README.md).

- Commit medido: `6f88014`.
- Entorno: build local de producción, BFF local en modo MOCK (`127.0.0.1:10100`), Chrome móvil emulado a 390×844 / DPR 3. No se llamó a G6.
- Pasada diagnóstica; el runner se detuvo manualmente después de guardar los reportes. Los puntajes impresos durante Lighthouse variaron frente al contenido final de los JSON, así que no se considera una corrida estable ni cierre final.

| Ruta | Rendimiento | Accesibilidad | Buenas prácticas | SEO | LCP | TBT |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Inicio `/` | 98 | 100 | 96 | 100 | 2,4 s | 90 ms |
| Catálogo `/catalogo` | 88 | 100 | 96 | 100 | 3,3 s | 240 ms |
| Ficha `/productos/producto-demostracion-4` | 86 | 100 | 92 | 100 | 4,0 s | 150 ms |

## Regresión visual existente

Se ejecutaron las seis combinaciones de tres rutas en escritorio y móvil. Inicio móvil y Catálogo en ambos tamaños pasaron. Inicio escritorio falló porque el snapshot guardado muestra el skeleton sin el hero actual (1506 px de alto frente a 1985 px actuales). Ficha falló en ambos tamaños antes de capturar porque el test espera “Productos relacionados” y el BFF MOCK respondió sin recomendaciones, estado que la UI omite correctamente.

No se regeneraron ni modificaron snapshots. No se cambió el checklist.

## Estado

La accesibilidad medida cumple 100 en las tres rutas. Los JSON guardados dejan Inicio en 98 y Catálogo/Ficha bajo el umbral. Hay variación entre mediciones que debe estabilizarse antes de aceptar el umbral de 90. La regresión visual necesita alinear el mock/assertion de relacionados y revisar el snapshot de Inicio contra el hero actual antes de aceptar una nueva referencia.
