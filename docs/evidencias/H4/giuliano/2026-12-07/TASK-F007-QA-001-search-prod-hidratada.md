# TASK-F007-QA-001 — retest de búsqueda en producción

**Issue:** [Frontend #30](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/issues/30)
**Ventana aproximada:** 2026-12-07, 01:10:36–01:11:17 UTC.
**Origen:** https://g1-marketplace-frontend.vercel.app/catalogo
**Deployment Vercel:** READY dpl_9dievsioRncHS6Z8BKp2yF434nJi.
**Source Frontend del deployment:** 4ebc1aedee88f4c4ce0633ebd207d296db61efe1.

El proxy FE de este SHA reenvía /api/catalog/* al BFF, copia X-Catalog-Source, X-Request-Id y traceparent, y aplica no-store. Resultados observados desde la UI:

| Búsqueda | Estado UI/API | Request ID |
| --- | --- | --- |
| q=G6%20QA%20Marketplace%20Desempate&pageSize=2 | UI mostró 1–2 de 2 productos; GET 200/REAL/no-store | 8f5b2149-9341-429a-990c-418bb493bb9b |
| q=g1-no-match-20261206&pageSize=2 | UI mostró 0 productos, “No encontramos productos con estos criterios” y acciones para limpiar/ver catálogo; GET 200/REAL/no-store | b422102a-115c-4888-a278-880c85830dd9 |
| q=a&pageSize=2 | UI mostró “Revisa tu búsqueda” y “Escribe entre 2 y 120 caracteres para buscar.”; no se observó GET a /api/catalog/products | No hubo request ID |

Esta observación registra casos positivo, vacío y longitud inválida en la UI del deployment indicado. No se ejecutó ni se observó un 503/timeout controlado. La respuesta visible del proxy no identifica el SHA del Backend ni aporta una traza upstream de APIM. Los gates de 503/timeout autorizados y trazabilidad de Backend #49 siguen pendientes; esta nota no afirma aceptación completa de #30.
