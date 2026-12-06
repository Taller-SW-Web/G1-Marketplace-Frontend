# Frontend #102 · Evidencia de QA del checkout

El alcance incluye el recorrido desplegado de dirección a cotización y pedido, cupón, timeout, doble clic, resultado incierto y la confirmación asíncrona F-034. [Frontend #102](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/issues/102)

## Evidencia cotejada con Ventas

Horas del 4 de diciembre de 2026 en UTC. La traza de Ventas fue compartida por Michael y el pago de ambos pedidos fue simulado.

| Pedido de prueba | Estado autoritativo de Ventas | Evidencia de Marketplace |
|---|---|---|
| `PED-2026-00110` | `CREADO` a las 02:10:39 → `PAGADO` a las 02:10:45. Pago confirmado, total S/ 94.90. | La captura del mismo pedido muestra `PAGADO` verificado por el BFF y el mismo total. |
| `PED-2026-00115` | `CREADO` a las 02:35:23 → `ANULADO` a las 02:35:28 por `PAGO_NO_COMPLETADO`. | La evidencia de UI muestra el comportamiento de rechazo. Queda por vincular la vista final con el mismo pedido. |

[Capturas de UI y logs](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/issues/69#issuecomment-7417836903)

## Validación local en `develop`

En [`be19788`](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/commit/be19788) (`develop`, tras fusionar PR #232) pasaron **76 pruebas de componentes** (6 suites) y **28 pruebas de servidor** (4 suites), además de `npm run typecheck`. Las suites emplean fixtures o dobles y cubren dirección, cupón, verificación del pago, recuperación, aviso de correo, detalle de pedido y propagación de `Retry-After`.

```sh
npm run test:components -- tests/components/checkout-address-benefits.test.tsx tests/components/checkout-bff-verify.test.tsx tests/components/checkout-payment-confirmation.test.tsx tests/components/checkout-recovery.test.tsx tests/components/order-detail-display.test.tsx tests/components/order-email-notice.test.tsx
npm run test:server -- tests/server/checkout-api-retry-after.test.ts tests/server/checkout-bff-route.test.ts tests/server/orders-detail-route.test.ts tests/server/orders-request-timeout.test.ts
npm run typecheck
```

## Estado del QA desplegado (06/12/2026)

La [cotización con dirección guardada](#cotización-con-dirección-guardada) quedó verificada en producción. El [alta de dirección](#alta-de-dirección) devolvió 503 en una corrida distinta.

### Cotización con dirección guardada

La corrida de las 19:40–19:42 UTC usó el Frontend de [producción](https://g1-marketplace-frontend.vercel.app) en [`4ebc1ae`](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/commit/4ebc1aedee88f4c4ce0633ebd207d296db61efe1), APIM `/v1` (rev4) y el Backend de Render en [`d89622c`](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/commit/d89622c), despliegue `dep-dcaq7ulg1s2s73c1d840`.

| Hora UTC | Solicitud en Render | Resultado observado | `requestId` | Duración |
|---|---|---|---|---:|
| 19:40:23.755 | `GET /api/v1/checkout/delivery-addresses` | `200`, la cuenta QA tenía una dirección guardada que se usó en checkout. | `f0b93346-f987-4964-8e3b-7d9f133ad844` | 399 ms |
| 19:41:06.684 | `POST /api/v1/checkout/quotes` | `200`, subtotal G6 real de S/ 79.90 y envío G2 real de S/ 8.00. Total estimado S/ 87.90, entrega en dos días. | `2db93bce-86f2-45cd-8969-7f27ec016724` | 8251 ms |
| 19:42:17.467 | `POST /api/v1/checkout/benefits` | `200`, G6 evaluó `SAVE20` y no aplicó descuento. El total se mantuvo en S/ 87.90. | `c0f28fd8-878b-4a52-8edf-da125aa45b28` | 6748 ms |

Las trazas corresponden al [servicio de producción de Render](https://dashboard.render.com/web/srv-db05v0navr4c73e9mnug/logs). La corrida llegó al resumen de checkout y terminó antes de crear un pedido.

### Alta de dirección

En la corrida de las 05:32 UTC, `GET /api/checkout/delivery-addresses` devolvió `200 []`. El intento de alta mediante `POST /api/checkout/delivery-addresses` devolvió `503 ADDRESS_SERVICE_UNAVAILABLE` en la integración con G7. Render registró el POST a las 05:32:07.271 UTC con `requestId` `54967e73-51c8-42b8-a8a2-9eb9eb8be077` y duración de 71 ms. El bloqueo queda acotado al alta. La corrida posterior cotizó con una dirección existente.

## Pendientes de Frontend #102

- Confirmar con Giuliano un cupón activo de G6 y las condiciones de la cesta para probar un descuento aplicado.
- Ejecutar doble clic, comprobar una operación y un pedido, y verificar el correo F-034 en el **buzón QA confirmado**. Queda por confirmar el acceso durante la corrida y el dato de cotejo del envío.
- Ejecutar la demora de cliente superior a 20 s y recuperar el estado de la misma operación. Verificar que `PREPARED` y `CREADO` se mantengan pendientes de pago.

## Batería para una sola ventana

| Caso | Evidencia necesaria |
|---|---|
| Dirección, cotización y cupón | Confirmar entorno y SHA. Guardar la cotización y los totales del pedido de prueba, con el resultado del cupón en el mismo recorrido. |
| Doble clic | Mostrar que ambos clics se resuelven como una sola operación y un solo pedido. Guardar ID de operación y referencia del pedido. |
| Timeout y resultado incierto | En un pedido sintético separado, demorar la respuesta en el cliente con DevTools o Playwright y registrar qué vio el usuario. Mantener disponibles las consultas de recuperación y verificar el resultado de la misma operación. `PREPARED` y `CREADO` se muestran pendientes hasta la confirmación de Ventas. |
| Pago rechazado | Cotejar el estado final en Frontend con la referencia del pedido anulado en Ventas. |
| F-034 asíncrona | Vincular el pedido pagado de la corrida con el evento o registro de envío y el correo recibido en el buzón QA. El aviso visual cubre la presentación del mensaje. |

Conservar URL, SHA, hora UTC y correlación por caso. Enlazar la corrida y pedir la revisión de Jim cuando esté completa.

Orden de ejecución en la ventana. Primero aplicar el cupón y hacer doble clic al confirmar el pedido sintético. Cotejar que haya una sola operación y un solo pedido. Usar ese mismo pedido para verificar F-034 en el buzón QA. Luego ejecutar el caso de demora del cliente con otro pedido sintético y recuperar el resultado mediante la consulta de la operación. Vincular el caso rechazado con evidencia de UI y Ventas del mismo pedido.

Jim aprobó una demora del lado del cliente superior a 20 s, sin cambios ni fallos inducidos en G5 o G6 compartidos. Medir el tiempo real y distinguir una demora de un timeout observado. En el código local, el proxy tiene un presupuesto habitual de 20 s y uno de 55 s para creación y consulta del pedido. Una demora de 20 s por sí sola no acredita que venciera ese último presupuesto. Si la respuesta se pierde tras despachar la solicitud sintética, consultar primero el estado de la misma operación antes de cualquier reintento.

## QA de producción relacionado con Backend #214

Jim pidió un repaso separado sobre los cortes desplegados. En la verificación del **06/12/2026 (`04:22–05:12 UTC`)** sobre `https://g1-marketplace-frontend.vercel.app` (`4ebc1ae` / `f123ce7` / Render `dep-dcaesk3rjlhs739ofef0`) pasaron sin `503`: Predator Flexible Ground (`S/ 259.00`, talla `MUL-42` → `201 ITEM_CREATED`, `MUL-43` → `404 SKU_NOT_AVAILABLE`), fusión del carrito invitado al iniciar sesión (`201`, `merged: true`), `move-to-wishlist` (`201`), `GET /api/orders/me` (`200 REAL`) y `GET /api/wishlist` (`200 OK`). Queda pendiente en #214 únicamente el límite de seis intentos con correo inventado (esperado `429`). [Backend #214](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/issues/214)
