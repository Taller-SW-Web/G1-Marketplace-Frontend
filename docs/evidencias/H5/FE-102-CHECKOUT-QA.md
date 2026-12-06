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

## Estado de despliegues y bloqueo en producción (`06/12/2026`)

**Cortes desplegados verificados:**
- Frontend `main`: `https://g1-marketplace-frontend.vercel.app` (SHA [`4ebc1ae`](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/commit/4ebc1aedee88f4c4ce0633ebd207d296db61efe1), PR #233).
- Backend `develop` (`984caaa`, PR #523) y Backend `main` ([`f123ce7`](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/commit/f123ce74c2029e58c89f728b3556040103004190) en Render `dep-dcaesk3rjlhs739ofef0` / `d89622c` en PR #524 con la corrección de retiro de carrito al confirmar pago).

**Intento E2E en producción (`06/12/2026 05:32 UTC`):**
- `GET /api/checkout/delivery-addresses` → **`200 []`**
- `POST /api/checkout/delivery-addresses` → **`503 ADDRESS_SERVICE_UNAVAILABLE`** (en G7), lo cual impide completar la creación de una dirección y pedido propio en el entorno desplegado hasta que G7 restablezca el servicio de direcciones.

**Pendientes previos a la ventana de corrida `REAL`:**
- [ ] Destrabar `POST /api/checkout/delivery-addresses` en G7 (hoy devuelve `503 ADDRESS_SERVICE_UNAVAILABLE`).
- [ ] Confirmar con Andrés el `MARKETPLACE_API_URL` configurado en Vercel Settings (si apunta a `main`, `staging` o APIM) y URL de Preview para `develop` si corresponde.
- [x] Confirmar correo de prueba para F-034 (`diegoespinozapicon@gmail.com`). Queda confirmar con Giuliano qué dato/referencia adicional usar para cotejar el envío en el buzón QA de ser necesario.

**Cuando se retome entre semana, mensaje para Andrés**

> Hola, Andrés. Ahora que ya se fusionaron `FE #232/#233` (`4ebc1ae`) y `BE #523/#524` (`d89622c`), ¿puedes confirmar a qué URL apunta `MARKETPLACE_API_URL` en Vercel Settings (y si hay URL de Preview para `develop`) para la corrida de #102? Gracias.

**Cuando se prepare la ventana, mensaje para Giuliano**

> Hola, Giuliano. Para Frontend #102 vamos a probar la confirmación por correo F-034 con un pedido sintético y pago simulado usando `diegoespinozapicon@gmail.com`. ¿Qué buzón QA adicional o dato te paso para verificar que el correo recibido corresponde a ese pedido? Gracias.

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
