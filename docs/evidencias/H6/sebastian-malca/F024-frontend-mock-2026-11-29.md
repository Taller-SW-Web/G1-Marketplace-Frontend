# F-024 · Verificación del frontend (MOCK)

- **Fecha y hora:** 29/11/2026, 18:02 (America/Lima)
- **Etiqueta:** MOCK · pruebas locales con respuestas de `fetch` simuladas; sin llamada a G5, G6 ni a producción.
- **Request ID de evidencia:** `MOCK-F024-20261129-180259` (identificador local del run; no corresponde a una petición HTTP real).
- **Comando:** `npm run test:components -- tests/components/checkout-api.test.ts tests/components/checkout-address-benefits.test.tsx`
- **Resultado:** 2 archivos y 33 pruebas aprobadas.
- **Casos:** solicitud del beneficio con `quoteId` y cupón; aceptación solo con respuesta completa; conservación de importes de la cotización; rechazo/error y mensajes seguros; aplicación y retiro visual del beneficio.
- **Alcance pendiente:** el proveedor G6 (`G-BENEFIT`) no está homologado en el entorno REAL. La referencia histórica de Ventas con 422 está obsoleta y no describe el flujo actual de G6; esta evidencia no acredita cupón real.
- **Actualización 30/11:** se repitieron los mismos 2 archivos / 33 pruebas; todas pasan. Se alineó el mock de errores con el mensaje de producción para `COUPON_NOT_APPLICABLE` y se verifica que la cotización vigente se conserva al rechazar el cupón. Sigue siendo MOCK, sin llamada a G6.
- **Actualización 01/12:** el escenario G6 queda en 2 archivos / 40 pruebas aprobadas, ahora con SKU `ADI-ENT22-AZU-M`, `ENTRENA5` válido (2.95 de descuento, total 56.05), rechazo `EQUIPATE5` con HTTP 200 `valid=false` / `MONTO_MINIMO_NO_ALCANZADO`, evaluación posterior sin cupón y separación explícita entre cupón rechazado y promoción automática. El total se toma solo de `result_amount`. Sigue siendo MOCK hasta completar la ventana G6.
- **Contrato para Backend:** G6 responde HTTP 200 con `valid=false` para el rechazo de negocio. El BFF debe normalizarlo como rechazo comercial según el contrato actual de Frontend (`COUPON_NOT_APPLICABLE`), sin cambiar la cotización ni presentarlo como indisponibilidad técnica.
