# UX-009 Checkout — evidencia visual

Capturas regeneradas en la rama de UX-009 sobre el merge local de `develop` (`67fd4c8`).
Se usó una fixture local de dos productos. El bloque de promoción destaca los códigos
disponibles; el detalle técnico de cotización queda plegado. No cambia la lógica de pedidos.

- `checkout-resumen-desktop.png`: 1440 x 1200 px, con total y acciones.
- `checkout-resumen-mobile.png`: viewport 390 x 1300 px, desplazado para mostrar promoción, total y acciones; placeholder corto para móvil.
- Capturas revisadas con Orca Browser; no se usaron servicios reales ni se creó un pedido.
- `npm run typecheck`: pasó.
- `npm run test:components`: 496 pasaron; 1 falló por el fixture del carrito actual en `checkout-flow.test.tsx`.
- `npm run test:checkout:e2e`: 5 pasaron; se omitió 1 prueba que requiere `backend-mock`.
