# Evidencia para revisión final de FE #102

[Issue #102](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/issues/102) · [Informe base en PR #234](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/pull/234)

## Despliegues de producción vinculados a las trazas

Los SHA se cotejaron con los estados de despliegue de GitHub/Vercel, el historial de Render y las horas UTC de las trazas. La aplicación pública fue [Marketplace](https://g1-marketplace-frontend.vercel.app) y el backend fue [g1-marketplace-backend](https://g1-marketplace-backend.onrender.com). Las letras de la primera columna identifican cada despliegue en la matriz.

| Tramo | Trazas observadas en UTC | Frontend Vercel | Backend Render |
|---|---|---|---|
| A | UI de `00115 ANULADO`, 06/12/2026 entre 19:35 y 19:45. | [`4ebc1aed`](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/commit/4ebc1aedee88f4c4ce0633ebd207d296db61efe1) · [Deploy 8320239858](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/actions/runs/47604521012/job/145939991726) | [`d89622c6`](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/commit/d89622c6d6ba11e80afa6f40e32868f91003b6f0) · [`dep-dcaq7ulg1s2s73c1d840`](https://dashboard.render.com/web/srv-db05v0navr4c73e9mnug/deploys/dep-dcaq7ulg1s2s73c1d840) |
| B1 | Cupón del 06/12/2026 a las 22:30:25. | [`084d1e0a`](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/commit/084d1e0ab138fc0f5a2eaf2ebf0830c845b084d7) · [Deploy 8331939496](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/actions/runs/47696403011/job/146230271281) | [`d89622c6`](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/commit/d89622c6d6ba11e80afa6f40e32868f91003b6f0) · [`dep-dcaq7ulg1s2s73c1d840`](https://dashboard.render.com/web/srv-db05v0navr4c73e9mnug/deploys/dep-dcaq7ulg1s2s73c1d840) |
| B2 | Alta del 06/12/2026 a las 23:21:44 y creación del 07/12/2026 a las 00:08:12. | [`084d1e0a`](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/commit/084d1e0ab138fc0f5a2eaf2ebf0830c845b084d7) · [Deploy 8331939496](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/actions/runs/47696403011/job/146230271281) | [`83c132f6`](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/commit/83c132f69f7f0368da6d26d80c6a2524ff991d51) · [`dep-dcau99u8bjmc73bfl6qg`](https://dashboard.render.com/web/srv-db05v0navr4c73e9mnug/deploys/dep-dcau99u8bjmc73bfl6qg) |
| C | Recuperación y envío de F-034 del 08/12/2026 a las 04:51. | [`ea727b4f`](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/commit/ea727b4f05f6cffa573494fe501cd903372897bc) · [Deploy 8367884097](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/actions/runs/47979413139/job/147184782645) | [`adcf10c4`](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/commit/adcf10c46c5c3b4077624bef95ed4eac926ebc84) · [`dep-dcboi9gm7kps73cudtog`](https://dashboard.render.com/web/srv-db05v0navr4c73e9mnug/deploys/dep-dcboi9gm7kps73cudtog) |

## Producción

| Caso | Resultado | Evidencia | Despliegue |
|---|---|---|---|
| Alta de dirección | Marketplace obtuvo `201` y un GET `200` posterior confirmó persistencia. | 06/12/2026 23:21:44.830 UTC, Render `9e119e48-171d-46c8-ad12-f3f7151a2449`. GET `32196111-9597-4eee-95bb-6e91e10ce78b`. | B2 |
| Cotización y cupón | Subtotal S/ 79.90, envío S/ 8.00, descuento S/ 3.99 y total S/ 83.91. G6 confirmó el redondeo del neto. | 06/12/2026 22:30:25.418 UTC, Render `3531a9ab-d8fc-4a43-8dea-721321348ca6`. | B1 |
| Doble clic | Un POST, una operación y un pedido. Ventas cotejó una única creación con la clave de idempotencia original. | Operación `538f4186-343c-467d-a446-49a32bd62cfc`, pedido `PED-2026-00123`, correlación G5 `f413fe00-a6f9-4334-a544-3d8bdf54ef06`. | B2 |
| Resultado pendiente | La respuesta original fue `409 ORDER_CREATION_PENDING` tras 30 905 ms. Las consultas devolvieron `202 SUBMITTED`. G5 confirmó después `PAGADO` en el mismo pedido. | 07/12/2026 00:08:12.647 UTC, Render `e4431441-80b5-4e0e-8390-7e0385a92bb6`. El timeout de transporte y la pantalla correspondiente se verifican en QA abajo. | B2 |
| Recuperación de 00123 | Se vinculó el pedido existente a la operación original y la consulta autenticada devolvió `200 SUCCEEDED/PAGADO`, S/ 83.91. El alta se envió una sola vez. | 08/12/2026 04:51:32.397 UTC, Render `ef299f41-ee2f-4efe-a09b-cfced31d4d5e`. | C |
| F-034 | Render registró `SENT` en un intento a las 04:51:36 UTC del 08/12 y guardó el Message-ID del proveedor. El correo apareció en Recibidos a las 23:51 del 07/12, hora de Lima. | [Resumen del correo recibido](fe-102-evidencia/f034-recibido-00123.png). Giuliano cotejó la aceptación del proveedor en Render. El evento del panel de Brevo quedó sin consultar. | C |
| Rechazo | El detalle en Marketplace muestra `PED-2026-00115 ANULADO` por S/ 94.90. Ventas reportó `PAGO_NO_COMPLETADO` para el mismo pedido. | [Detalle en Marketplace](fe-102-evidencia/00115-anulado.png) · [Traza de rechazo de Ventas en FE #69](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/issues/69#issuecomment-7417836903). | A |

## Timeout controlado en QA local

Playwright ejecutó el checkout de Frontend `5dcaea6` en modo BFF sobre localhost, con respuestas sintéticas y tráfico del navegador limitado a ese origen. En Edge, la solicitud de creación terminó con `net::ERR_TIMED_OUT` tras **21 015 ms**. La UI mostró el aviso de resultado incierto y mantuvo la operación en verificación cuando QA respondió `202 SUBMITTED/CREADO`. Un GET posterior devolvió `200 SUCCEEDED/PAGADO` y se mostró la confirmación del mismo pedido sintético. Antes del pago, las etapas `PREPARED` y `CREADO` carecían de la confirmación de pedido.

| Dato | Resultado |
|---|---|
| Operación sintética | `11111111-2222-4333-8444-555555555102` |
| Pedido sintético | `PED-2026-00902` |
| Solicitudes de creación | 1 POST |
| Lecturas de la operación | 2 GET al mismo ID |
| Playwright | 1 prueba aprobada |

[Pantalla de resultado incierto](fe-102-evidencia/qa-resultado-incierto.png) · [Pantalla tras recuperar la misma operación](fe-102-evidencia/qa-operacion-recuperada.png) · [Caso reproducible en Playwright](../../../tests/checkout.spec.ts)

Jim confirmó, según el mensaje compartido por Diego, que este caso de QA local cubre el criterio de timeout y pidió completar la matriz con las evidencias desplegadas y sus SHA para cerrar la issue.

Para repetir en PowerShell desde Frontend:

```powershell
$env:NEXT_PUBLIC_CHECKOUT_MODE = 'bff'
$env:CHECKOUT_MODE = 'bff'
npm run test:checkout:e2e -- -g 'controlled timeout recovers'
```
