# UX-009 Checkout — evidencia visual

Previsualización local del resumen para el escenario aislado Nike Pitch (`NIK-PITCH-05`),
actualizada sobre `develop`. La fixture usa S/ 89.90 + S/ 12.50 de envío y bloquea
continuar a preparación/pedido.

- `checkout-resumen-desktop.png`: 1440 px de ancho.
- `checkout-resumen-mobile.png`: viewport de 390 x 844 px.
- Capturas revisadas con Orca Browser; no se usaron servicios reales ni se creó un pedido.
- Validación: `npm run typecheck`, `npm run test:components` (489 pruebas),
  `npm run test:server` (139 pruebas) y `npm run test:checkout:e2e` (5 pasaron,
  1 omitida por requerir backend-mock).
