# TASK-F006-QA-001 — retest positivo de Home en producción

**Issue:** [Frontend #28](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/issues/28)
**Ventana:** 2026-12-07, 00:29–00:50 UTC.
**Origen:** https://g1-marketplace-frontend.vercel.app
**Deployment Vercel:** READY dpl_9dievsioRncHS6Z8BKp2yF434nJi.
**Source Frontend del deployment:** 4ebc1aedee88f4c4ce0633ebd207d296db61efe1.

La Home hidratada mostró categorías y tarjetas. La ruta GET /api/catalog/home respondió HTTP 200, X-Catalog-Source: REAL y Cache-Control: no-store; devolvió 11 categorías y featuredProducts incluyó g6-qa-marketplace-ord-001, UUID 93f7f500-077d-432e-be98-31cb9ee0d66d. Request ID devuelto por el proxy: 1d230255-9f32-4811-b800-7c314af51fe9.

Este es un resultado positivo actual para Home. No reemplaza la conformidad anterior de Sebastián, que se limitó al corte visual del 27/11. No se acreditaron aquí errores/timeout autorizados ni el recorrido O-003 Home→Producto. No se atribuye SHA de Backend ni traza APIM a la respuesta de proxy; #28 permanece incompleta para los criterios restantes.
