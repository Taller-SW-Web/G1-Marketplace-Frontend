# UX-009 Checkout — evidencia visual

Previsualización local del resumen para el escenario aislado Nike Pitch (`NIK-PITCH-05`).
La fixture usa S/ 89.90 + S/ 12.50 de envío y bloquea continuar a preparación/pedido.

- `checkout-resumen-desktop.png`: 1440 px.
- `checkout-resumen-mobile.png`: 390 × 844 px.
- Captura revisada con Orca Browser; no se usaron servicios reales ni se creó un pedido.
- Validación: `npm run typecheck`, `npm run test:components` (467 pruebas),
  `npm run test:checkout:e2e` (4 pasaron, 1 omitida por requerir backend-mock).
