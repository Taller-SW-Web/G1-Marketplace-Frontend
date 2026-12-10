# QA de estados de checkout · FE #154

Retest local el 30/11/2026 sobre `develop` `1611236`, con Google Chrome 158 y el build de producción (`E2E_PROD=1`). Se cubrieron escritorio (1280 × 900), móvil (390 × 844) y móvil pequeño (320 × 900). Pasaron cinco pruebas con fixtures locales y tres pruebas de recuperación con respuestas del proveedor interceptadas. Los datos son sintéticos; no hubo cobros ni llamadas a proveedores desplegados.

| Escenario | Escritorio · 1280 px | Móvil · 390 px | Móvil pequeño · 320 px |
| --- | --- | --- | --- |
| V-011 · Resumen del pedido | [Captura](./desktop-v011-resumen.png) | [Captura](./mobile-v011-resumen.png) | [Captura](./small-mobile-v011-resumen.png) |
| V-011 · Cupón aplicado | [Captura](./desktop-v011-cupon-aplicado.png) | [Captura](./mobile-v011-cupon-aplicado.png) | [Captura](./small-mobile-v011-cupon-aplicado.png) |
| V-012 · Pago simulado, consentimiento requerido | [Captura](./desktop-v012-pago-simulado.png) | [Captura](./mobile-v012-pago-simulado.png) | [Captura](./small-mobile-v012-pago-simulado.png) |
| V-013 · Formulario de creación de pedido | [Captura](./desktop-v013-creacion-orden.png) | [Captura](./mobile-v013-creacion-orden.png) | [Captura](./small-mobile-v013-creacion-orden.png) |
| V-014 · Pedido fixture confirmado y aviso de correo | [Captura](./desktop-v014-confirmado-fixture.png) | [Captura](./mobile-v014-confirmado-fixture.png) | [Captura](./small-mobile-v014-confirmado-fixture.png) |
| V-014 · Respuesta 202, pedido por confirmar | [Captura](./desktop-v014-verificacion-pendiente.png) | [Captura](./mobile-v014-verificacion-pendiente.png) | [Captura](./small-mobile-v014-verificacion-pendiente.png) |
| V-014 · Error 503 y opción de reintento | [Captura](./desktop-v014-error-recuperable.png) | [Captura](./mobile-v014-error-recuperable.png) | [Captura](./small-mobile-v014-error-recuperable.png) |
| V-014 · Respuesta 200 tras reintento | [Captura](./desktop-v014-confirmado-tras-reintento.png) | [Captura](./mobile-v014-confirmado-tras-reintento.png) | [Captura](./small-mobile-v014-confirmado-tras-reintento.png) |

## Reproducción

Después de instalar las dependencias y Edge que usa la configuración del repositorio, ejecutar:

```bash
E2E_PROD=1 npm run test:checkout:e2e -- -g 'checkout local fixtures|address form|address and quote'
E2E_PROD=1 NEXT_PUBLIC_CHECKOUT_MODE=backend-mock npm run test:checkout:e2e -- -g 'checkout verification recovers'
```

La recuperación simulada ejecuta tres consultas de lectura: `202 SUBMITTED/CREADO`, `503 SALES_UNAVAILABLE` y `200 SUCCEEDED/PAGADO`. Las pruebas confirman que el estado pagado aparece solo tras la respuesta final, que el intento de verificación deja de mostrarse y que la misma operación permite reintentar. En pantallas menores de 360 px, el indicador de progreso usa dos columnas para conservar completas las etiquetas.

La prueba de cotización con Cart persistido requiere un Backend local y una base PostgreSQL desechable; no formó parte de este retest. La validación del checkout con proveedores desplegados sigue en las tareas de integración.
