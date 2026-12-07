# BE #57 · retest REAL de orden y continuidad entre páginas

## Corte observado

- Fecha: 2026-12-07 03:46–03:48 UTC (2026-12-06 22:46–22:48, Lima).
- Frontend: Preview Vercel `qa/c001-staging`, deployment `dpl_3qK7zdWzUkKfUbwH2EHyFvuLU8H5`, FE SHA `46ae7bcfc3e63b40e71e30d171027abf30c30f0f`.
- Backend: Render `g1-marketplace-backend-staging`, SHA del despliegue live `83c132f69f7f0368da6d26d80c6a2524ff991d51`.

## Orden global y paginación

Se consultaron las tres páginas del universo de 50 productos con cada orden. Las seis respuestas fueron HTTP 200, `X-Catalog-Source: REAL` y `Cache-Control: no-store`. Render registró los mismos request IDs como `GET /api/v1/catalog/products`, `source=REAL`, 200.

| Orden | Página 1 | Página 2 | Página 3 | Límites observados |
| --- | --- | --- | --- | --- |
| `NAME_ASC` | 24 · `40c62c62-7865-4b95-a7d8-21310b7399b9` | 24 · `b969e044-ebd0-43b5-af40-41ac7fc7f2bb` | 2 · `cdf71c93-1854-4a8b-94f5-b8d5ca945eb1` | Nike Downshifter 14 → Nike Everyday Plus Cushioned → Puma Ultra Play → Under Armour Charged Pursuit 3 |
| `NAME_DESC` | 24 · `f53f782f-986e-4e0f-b7a0-0d8bbfeb1278` | 24 · `4920a366-b10f-42fa-b233-68693fea205c` | 2 · `c9f3a0d4-57fe-4b1a-be74-eb152cd4a86d` | Nike Journey Run → Nike Flight → adidas Duramo SL → adidas Copa Pure 2 League FG |

Las seis respuestas informaron el total de 50 elementos y 3 páginas, con los números de página 0, 1 y 2. El selector de UI mostró **Nombre: Z a A** para `sort=NAME_DESC`.

## Empate por ID

El producto `G6 QA Marketplace Desempate` aparece dos veces con IDs distintos. En ambos órdenes, el resultado coloca primero `8ad24563-c9da-4305-b650-1dd47a14fffb` y luego `93f7f500-077d-432e-be98-31cb9ee0d66d`: ID ascendente para el empate de nombre. Los dos elementos quedaron juntos en una sola página de cada orden.

## Límites del retest

Este corte acredita los órdenes ascendente/descendente y continuidad observada en los límites de página con datos REAL del Preview y logs del Backend staging. No aporta la garantía/versionado de proveedor ni una traza APIM; tampoco cubre fallo o timeout autorizado. #57 permanece abierta hasta completar esos gates y la revisión de Leónidas/Sebastián.
