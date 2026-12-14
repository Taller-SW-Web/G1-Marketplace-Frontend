# Plan de pruebas G6 · Marketplace · 1 y 3 de diciembre de 2026

## Ventanas y precondiciones

- Ventanas informadas por G6: 01/12/2026 y 03/12/2026, 09:00–13:00, America/Lima.
- Gateway temporal: `https://api-gateway.calmgrass-aec0b33c.chilecentral.azurecontainerapps.io/api/v1`.
- Coordinación: Gabriel Poma. Revisión de logs: Axel Cueva.
- Antes de iniciar, confirmar qué ventana usará el equipo, que G6 reactivó Azure y habilitó la regla CROSS_SELL “Completa tu Equipamiento”.
- **Actualización 01/12 02:46 UTC:** G6 aprobó para `modulo-marketplace` (audiencia `api-productos`) los scopes `recomendaciones:leer`, `promociones:evaluar` y `cupones:validar`; `catalogo:leer` sigue autorizado. Falta que G7 asigne/confirme el grant efectivo en la emisión y que G6 confirme la reactivación/verificación del entorno. No iniciar llamadas hasta esas dos confirmaciones.
- G7 debe emitir un JWT de servicio vigente para Marketplace con `sub=modulo-marketplace`, `tipo=servicio`, `aud` que incluya `api-productos` y los cinco grants: `precios:leer`, `inventario:disponibilidad:leer`, `recomendaciones:leer`, `promociones:evaluar`, `cupones:validar`.
- El contrato público de G7 define `POST /api/v1/auth/token` con `application/x-www-form-urlencoded`, `grant_type=client_credentials`, `client_id`, `client_secret` y scopes solicitados separados por espacio. Host desplegado documentado por el Backend: `https://g7-auth-service.onrender.com/api/v1`. Usar `client_id=modulo-marketplace`; confirmar los grants con G7. El token vence a los 15 minutos: solicitarlo justo al inicio de la ventana y verificar la lista de scopes retornada. El secreto no se registra en este plan.
- Para promociones/cupones, usar `customer_ref` igual al `sub` de un usuario de prueba de G7. No reutilizar el `sub` del token de servicio.
- Revisar vigencia y claims del JWT sin copiarlo a este documento ni a logs compartidos. Un UUID de correlación nuevo por solicitud.
- Todas las solicitudes las hace el backend/BFF con el token server-only; el navegador conserva las rutas same-origin del frontend.

## Casos HTTP

| # | Operación | Solicitud de prueba | Resultado esperado |
| --- | --- | --- | --- |
| 1 | Precio F-012 | `GET /precios/skus/NIK-PITCH-05?canal=MARKETPLACE` | HTTP 200; regular 89.90 PEN, sin oferta, fallback global (`channel_id=null`). |
| 2 | Inventario F-014 | `POST /inventario/disponibilidad/comercial/verificar`; `channel_id=MARKETPLACE`, `fulfillment.mode=ENVIO_DOMICILIO`, `fulfillment_ref=FULFILLMENT_DEFAULT`, `NIK-PITCH-05 × 1`. | HTTP 200; `binding=false`; `SUFICIENTE`. No reserva stock. |
| 3 | Recomendaciones F-015 | `GET /recomendaciones?productoId=abab3400-46eb-58f7-78d5-8204418b60d9&canal=MARKETPLACE` | Tras activar la regla, HTTP 200 con candidatos adidas Entrada 22 y Nike Park VII. Confirmar precio/availability devueltos. |
| 4 | Evaluar beneficio F-024 | `POST /promociones/evaluar`; `ENTRENA5`, SKU `ADI-ENT22-AZU-M × 1`, `customer_ref` de usuario de prueba. | HTTP 200; original 59.00, descuento 2.95, total 56.05 PEN (`result_amount` autoritativo). |
| 5 | Validar cupón aceptado F-024 | `POST /cupones/validar`; mismos datos y `ENTRENA5`. | HTTP 200; `valid=true`, descuento 2.95, total 56.05 PEN. La validación no consume el cupón. |
| 6 | Validar cupón rechazado F-024 | `POST /cupones/validar`; misma cesta con `EQUIPATE5`. | HTTP 200; `valid=false`, `MONTO_MINIMO_NO_ALCANZADO`, descuento 0, total 59.00 PEN. Es rechazo de negocio, no fallo técnico. |

El contrato contempla además disponibilidad `INSUFICIENTE` e `INDETERMINADO`; no forzar cambios de stock para generar esos estados. Un 200 con recomendaciones vacías es un resultado comercial válido; un fallo técnico debe conservarse como error, no como lista vacía.

Los escenarios están separados para no contaminar resultados: `fixtures/nike-pitch.json` cubre F-012/F-014 con `NIK-PITCH-05`; `fixtures/adidas-shorts.json` cubre F-015/F-024 con `ADI-ENT22-AZU-M`. Son datos MOCK de resultados esperados, no llamadas ejecutadas, y no incluyen pedidos ni reservas.

Para F-024, el importe final se toma exclusivamente de `result_amount`; no se deriva de `original_amount - discount_amount`. Un rechazo HTTP 200 con `valid=false` es un resultado de negocio y no debe presentarse como promoción aplicada ni como fallo técnico.

## Registro de resultados (rellenar durante la ventana)

Para cada una de las seis llamadas, guardar fecha/hora Lima, método/ruta, status HTTP, `X-Correlation-Id`, resultado resumido y confirmación de Axel en logs. No guardar JWT, secretos ni datos personales. Si no se completan todas las llamadas dentro de una ventana, dejar el caso como pendiente para la siguiente.

| # | Fecha/hora Lima | HTTP | X-Correlation-Id | Resultado / confirmación de log |
| --- | --- | ---: | --- | --- |
| 1 | Pendiente | — | Pendiente | — |
| 2 | Pendiente | — | Pendiente | — |
| 3 | Pendiente | — | Pendiente | — |
| 4 | Pendiente | — | Pendiente | — |
| 5 | Pendiente | — | Pendiente | — |
| 6 | Pendiente | — | Pendiente | — |

## Adaptación BFF requerida

- Traducir precio G6 (snake_case) al `PriceDTO` del Marketplace.
- Traducir resultados G6 de disponibilidad a los estados del contrato FE sin inferir cantidades de stock que G6 no devuelve.
- Enriquecer candidatos de recomendaciones con slug, nombre e imagen del catálogo; el JSON de G6 no trae esos campos y no es el DTO que consume el navegador.
- Checkout FE envía `quoteId` y `couponCode` al BFF. Backend debe resolver líneas y `customer_ref`, ejecutar evaluación/validación G6 y mapear `valid=false` como rechazo comercial conforme al contrato FE actual (`COUPON_NOT_APPLICABLE`), manteniendo la cotización vigente.
- La URL directa y el JWT de servicio no se configuran ni exponen desde el navegador.

## Riesgo de autorización

La OpenAPI 0.7.0-rc.3 marca los scopes externos como pendientes de registro y la allowlist publicada de `recomendaciones:leer` solo enumera `modulo-chatbot`. El 01/12 G6 aprobó los tres scopes para `modulo-marketplace`, pero G7 debe confirmar y provisionar el grant efectivo antes de probar esas rutas. La aprobación de G6 y la allowlist contractual no demuestran por sí solas que G7 haya emitido el permiso.
