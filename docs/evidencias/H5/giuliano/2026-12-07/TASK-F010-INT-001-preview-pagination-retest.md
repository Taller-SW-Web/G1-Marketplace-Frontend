# BE #61 · retest REAL de paginación en Preview

## Corte observado

- Fecha: 2026-12-07 03:39–03:43 UTC (2026-12-06 22:39–22:43, Lima).
- Frontend: Preview Vercel `qa/c001-staging`, deployment `dpl_3qK7zdWzUkKfUbwH2EHyFvuLU8H5`, FE SHA `46ae7bcfc3e63b40e71e30d171027abf30c30f0f`.
- Backend: Render `g1-marketplace-backend-staging`, SHA del despliegue live `83c132f69f7f0368da6d26d80c6a2524ff991d51`.

## Camino positivo y paginación

El listado de productos respondió HTTP 200 con `X-Catalog-Source: REAL` y `Cache-Control: no-store`. Se observó el universo de 50 elementos sin asumir una instantánea entre requests:

| Página | URL | Elementos | Total/páginas | Request ID |
| --- | --- | ---: | --- | --- |
| 1 | `/catalogo` | 24 | 50 / 3 | `582d67ca-f2d0-40a7-b057-a19926f6b2a1` |
| 2 | `/catalogo?page=1` | 24 | 50 / 3 | `946869dc-c5ea-4704-bd44-bda843df49ef` |
| 3 | `/catalogo?page=2` | 2 | 50 / 3 | `82f25143-e542-4825-8075-d72a89c68bd4` |

La comparación de los slugs de las tres respuestas dio **50 únicos, sin duplicados**. En la UI, Siguiente llevó de Página 1 a `page=1` y luego a `page=2`; el último estado mostró `Página 3 de 3` y `Mostrando 49–50 de 50 productos`.

Desde `page=2`, al aplicar la marca Nike, la URL eliminó el parámetro `page`, volvió a `page.number=0` y mostró `Mostrando 1–19 de 19 productos`. La respuesta fue 200/REAL/no-store; request ID `8e7adb5b-3485-4b11-8960-f17e926eb535`.

## Correlación con Render y límites

Los logs de aplicación de Render registran los mismos cuatro request IDs y la ruta `/api/v1/catalog/products`, cada uno como `catalog_read`, `source=REAL`, HTTP 200. Los tres listados y el filtro fueron GET; no hubo escrituras.

Este corte cubre páginas/extremos, total, deduplicación observada, URL y reinicio de página al aplicar filtro en el Preview. No aporta una traza APIM ni prueba negativa/timeout autorizada. #61 permanece abierta hasta completar esos gates y revisión independiente.
