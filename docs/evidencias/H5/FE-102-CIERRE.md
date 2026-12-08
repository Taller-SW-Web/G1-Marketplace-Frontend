# Evidencia para revisión final de FE #102

[Issue #102](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/issues/102) · [Informe base en PR #234](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/pull/234)

## Producción

| Caso | Resultado | Evidencia |
|---|---|---|
| Alta de dirección | Marketplace obtuvo `201` y el GET posterior confirmó persistencia. | 06/12/2026 23:21:44.830 UTC, Render `9e119e48-171d-46c8-ad12-f3f7151a2449`. |
| Cotización y cupón | Subtotal S/ 79.90, envío S/ 8.00, descuento S/ 3.99 y total S/ 83.91. G6 confirmó el redondeo del neto. | 06/12/2026 22:30:25.418 UTC, Render `3531a9ab-d8fc-4a43-8dea-721321348ca6`. |
| Doble clic | Un POST, una operación y un pedido. Ventas cotejó una única creación con la clave de idempotencia original. | Operación `538f4186-343c-467d-a446-49a32bd62cfc`, pedido `PED-2026-00123`, correlación G5 `f413fe00-a6f9-4334-a544-3d8bdf54ef06`. |
| Resultado pendiente | La respuesta original fue `409 ORDER_CREATION_PENDING` tras 30 905 ms. Las consultas devolvieron `202 SUBMITTED`. G5 confirmó después `PAGADO` en el mismo pedido. | 07/12/2026 00:08:12.647 UTC, Render `e4431441-80b5-4e0e-8390-7e0385a92bb6`. La corrida acredita una respuesta HTTP 409 y un resultado pendiente. El timeout de transporte y la pantalla correspondiente se verifican en QA abajo. |
| Recuperación de 00123 | Se vinculó el pedido existente a la operación original y la consulta autenticada devolvió `200 SUCCEEDED/PAGADO`, S/ 83.91. El alta se envió una sola vez. | 08/12/2026 04:51:32.397 UTC, Render `ef299f41-ee2f-4efe-a09b-cfced31d4d5e`. |
| F-034 | Brevo aceptó la confirmación en un intento a las 04:51:36 UTC del 08/12. El correo del mismo pedido apareció en Recibidos a las 23:51 del 07/12, hora de Lima. | [Resumen del correo recibido](fe-102-evidencia/f034-recibido-00123.png). Giuliano cotejó el Message-ID con el envío de producción. |
| Rechazo | El detalle en Marketplace muestra `PED-2026-00115 ANULADO` por S/ 94.90. Ventas reportó `PAGO_NO_COMPLETADO` para el mismo pedido. | [Detalle en Marketplace](fe-102-evidencia/00115-anulado.png) · [Traza de rechazo de Ventas en FE #69](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/issues/69#issuecomment-7417836903). |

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

Para repetir en PowerShell desde Frontend:

```powershell
$env:NEXT_PUBLIC_CHECKOUT_MODE = 'bff'
$env:CHECKOUT_MODE = 'bff'
npm run test:checkout:e2e -- -g 'controlled timeout recovers'
```
