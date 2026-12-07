# TASK-F009-QA-001 — retest de orden en producción

**Issue:** [Frontend #34](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/issues/34)
**Ventana:** 2026-12-07, 00:29–00:50 UTC.
**Origen:** https://g1-marketplace-frontend.vercel.app/catalogo
**Deployment Vercel:** READY dpl_9dievsioRncHS6Z8BKp2yF434nJi.
**Source Frontend del deployment:** 4ebc1aedee88f4c4ce0633ebd207d296db61efe1.

En la UI publicada se observaron cuatro solicitudes para NAME_ASC/NAME_DESC y páginas 0/1. Las cuatro respuestas fueron HTTP 200/REAL/no-store, con total 2. Para estos dos homónimos empatados por nombre, el orden combinado de páginas fue ord-002 (8ad24563-c9da-4305-b650-1dd47a14fffb) antes de ord-001 (93f7f500-077d-432e-be98-31cb9ee0d66d), por ID ascendente.

| sort | página | Request ID devuelto |
| --- | ---: | --- |
| NAME_ASC | 0 | bd83ca53-86c7-4c5a-8f01-948a75a51dbe |
| NAME_ASC | 1 | c81fd181-d439-4253-88d1-2323ededd604 |
| NAME_DESC | 0 | ab46095b-69fe-4d45-b582-ba26360e499b |
| NAME_DESC | 1 | 5bdc4101-d2a9-4c80-8145-b0c37b41ad54 |

Al cambiar de página 1 a NAME_DESC, la URL quitó page y conservó q/pageSize; volvió a página 0. La respuesta fue HTTP 200/REAL, ord-002, total 2, request 9db0944a-3edf-4e41-a50a-36277120e81c.

Como negativo separado, GET /api/catalog/products?q=G6 QA Marketplace Desempate&pageSize=1&sort=DROP devolvió HTTP 400, INVALID_SORT, título “Selecciona un orden permitido.”, requestId e67f015f-692e-4a17-82a6-8bdd4ef4dd02. Esa respuesta no incluyó X-Catalog-Source; este registro no atribuye una llamada upstream. La prueba focal local define una aserción para que INVALID_SORT no invoque al proveedor, pero el intento anterior de Vitest no cargó las suites por falta de binding nativo; no se informa aquí como prueba ejecutada/pasada.

Los IDs son respuestas del proxy FE→BFF, no correlation IDs de APIM ni un SHA de Backend. La evidencia positiva se limita a estos dos productos; no establece orden global o disponibilidad continua. #34 conserva los gates que exceden este retest.
