# BE #45 · retest positivo de Home en staging Preview

## Corte observado

- Fecha: 2026-12-07 03:30:17 UTC (2026-12-06 22:30, Lima).
- Frontend: Preview Vercel `qa/c001-staging`, deployment `dpl_3qK7zdWzUkKfUbwH2EHyFvuLU8H5`, FE SHA `46ae7bcfc3e63b40e71e30d171027abf30c30f0f`.
- Backend: servicio Render `g1-marketplace-backend-staging`, rama `main`; despliegue live `dep-dcau98a9lscs73b3cpmg`, SHA `83c132f69f7f0368da6d26d80c6a2524ff991d51`. Render también lista un intento posterior de redeploy del mismo SHA como `update_failed`; la evidencia corresponde al servicio que estaba live durante la solicitud.

## Resultado de la ruta positiva

En el Preview se abrió Inicio sin autenticación. `GET /api/catalog/home` devolvió HTTP 200, `X-Catalog-Source: REAL`, `Cache-Control: no-store`; request ID `c36b2b40-cd44-499e-9e70-ea563554df07`.

El cuerpo tuvo 11 categorías y exactamente un `featuredProduct`: ID `93f7f500-077d-432e-be98-31cb9ee0d66d`, slug `g6-qa-marketplace-ord-001`, nombre `G6 QA Marketplace Desempate`. Corresponde al producto sintético de G6 aprobado por PO para QA en [el comentario de #45](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/issues/45#issuecomment-7197679085). El ranking de «Más vendidos» permanece fuera del alcance H5 por decisión del PO.

El log de aplicación de Render en la misma ventana registra el mismo request ID en `/api/v1/catalog/home`, `source=REAL`, HTTP 200 y `durationMs=2447`; además el acceso HTTP registra GET 200 en 2449 ms. Esto vincula la respuesta de Vercel con el servicio Backend staging observado.

## Límite del retest

Este corte acredita un camino positivo REAL de Home y el destacado QA aprobado. No proporciona una traza/correlation ID de APIM ni prueba negativa o timeout autorizado de G6. No se tocó configuración, no se activaron flags, no se hicieron escrituras y no se consultó producción. La ruta de fallo y su recuperación quedan pendientes; #45 permanece abierta para completar esos gates y revisión independiente.
