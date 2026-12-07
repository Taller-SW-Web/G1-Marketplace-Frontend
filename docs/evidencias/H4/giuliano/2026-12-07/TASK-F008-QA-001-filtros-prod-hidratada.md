# TASK-F008-QA-001 — retest de filtros en producción

**Issue:** [Frontend #32](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/issues/32)
**Ventana:** 2026-12-07, 00:29–00:50 UTC.
**Origen:** https://g1-marketplace-frontend.vercel.app/catalogo
**Deployment Vercel:** READY dpl_9dievsioRncHS6Z8BKp2yF434nJi.
**Source Frontend del deployment:** 4ebc1aedee88f4c4ce0633ebd207d296db61efe1.

El proxy FE de este SHA reenvía las solicitudes /api/catalog/* al BFF, copia X-Catalog-Source, X-Request-Id y traceparent, y aplica no-store. Los siguientes request IDs fueron devueltos por la ruta del proxy:

| Acción de UI | Resultado |
| --- | --- |
| Aplicar 40–50 conservando q, página y sort ya seleccionados | HTTP 200/REAL; ord-002, total 1; request 9bba7ae0-2af0-4911-a349-780e50f787f3 |
| Categoría Balones + marca Nike + 40–50 + q + sort=NAME_ASC | HTTP 200/REAL; ord-002, total 1; request 936f6ed6-5334-422e-8be8-704e4a4faba0 |
| Rango invertido 60–45 | Mostró “El precio mínimo no puede superar al máximo.”; Aplicar quedó deshabilitado y no se observó un GET nuevo |
| Overlay móvil, viewport 390×844: editar 40→45 y pulsar Escape | El diálogo cerró, la URL no cambió y el foco volvió al disparador; al reabrir, el valor seguía en 40 y no se observó un request nuevo |

Los positivos observan productos en una combinación de esta sesión y el negativo de rango inválido se detuvo antes de una nueva solicitud. No se observó una respuesta negativa/timeout controlada de G6, ni se declara que las tres respuestas positivas prueben todos los casos del DoD. FE #31 y BE #53 siguen siendo dependencias separadas; #32 no queda cerrada.
