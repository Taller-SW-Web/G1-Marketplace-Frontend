# F-031 · QA funcional · FE #78

Fecha del corte: 2026-11-30
Issue: [Frontend #78 — TASK-F031-QA-001](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/issues/78), abierto y asignado a `saire22` al consultar; sin comentarios.
Worktree/rama: `.codex-worktrees/f031-fe77-reorder` · `codex/f031-fe77-reorder`
Base local: `161123618d7e49f8dcf65c49886658829210d67a`
Tipo de evidencia: **LOCAL / MOCK** con fixtures sintéticos.

La worktree ya contenía cambios sin commit de implementación de #77 al iniciar #78; se conservaron. Para esta tarea solo se editaron pruebas y este informe.

## Alcance y resultado

El issue pide probar agotados y ajustes, resultado parcial, resultado sin añadidos, doble clic, timeout/reintento e interacciones visuales documentadas. La implementación que se evaluó corresponde a los cambios locales de #77 en esta misma worktree; las pruebas no llaman a Backend, G5 ni servicios desplegados.

| Criterio | Evidencia | Resultado |
|---|---|---|
| Presentación por estado de pedido | El CTA se muestra en lista y detalle de pedidos que el historial/detalle ya devolvió, también para estado `CREADO`; no se infiere elegibilidad por una lista local de estados. La autorización y elegibilidad final quedan en backend. | Pasa con fixture (MOCK); no prueba autorización real. |
| RC-01 · producto agotado excluido con motivo | `tests/components/reorder-components.test.tsx`: resultado parcial contiene `SKU-EMPTY-STOCK` como `OUT_OF_STOCK`, muestra “No hay unidades disponibles” y el SKU no aparece en la región de productos agregados. | Pasa (MOCK). |
| RC-02 · parcial conserva lo elegible | Mismo caso: `SKU-AVAILABLE` se muestra agregado con cantidad confirmada aunque existan ajustes por baja y stock. | Pasa (MOCK). |
| Separación de resultado | La UI agrupa `STOCK_LIMIT` bajo “Ajustados”, `NOT_AVAILABLE`/`OUT_OF_STOCK` bajo “No disponibles” y `COMMERCE_DATA_UNAVAILABLE` bajo “Disponibilidad por confirmar” con texto neutral y sin indicar que se agregó. | Pasa (MOCK). |
| RC-03 · ningún añadido no comunica éxito | Caso de resultado vacío: título y anuncio accesible dicen que no se agregaron productos y no se ofrece “Ver carrito”. | Pasa (MOCK). |
| RC-04 · doble clic | `tests/components/order-detail-reorder.test.tsx`: dos clicks mientras POST está pendiente producen una sola petición de reorden; el botón queda deshabilitado durante `REORDERING`. | Pasa (MOCK). |
| Timeout · sin retry automático | Caso de timeout: después del error sólo existen GET del detalle y un POST; el retry es manual y conserva la misma clave de idempotencia. | Pasa (MOCK). |
| Error upstream 503 | Caso añadido: 503 presenta alerta, no repite la petición automáticamente; retry manual posterior completa el flujo y conserva la misma clave. | Pasa (MOCK). |
| Estados y transición de resultado | Pruebas de detalle/componentes cubren listo→reordenando→completo, parcial y sin añadidos; además 401/409 y recuperación, incluido enlace de inicio de sesión y acceso al carrito en conflicto. | Pasa (MOCK). |
| Accesibilidad | El diálogo tiene nombre accesible, región/anuncio de estado; prueba de componentes verifica foco inicial, trampa de Tab/Shift+Tab, Escape y retorno del foco. | Pasa en Vitest/jsdom (MOCK); no es auditoría de navegador/lector de pantalla. |
| API/BFF · rechazos | `tests/server/orders-reorder-route.test.ts` valida flag apagado sin llamada upstream, origen cruzado, cuerpo no vacío, UUID inválido, rechazo de `Authorization`, sesión opaca permitida y propagación de upstream 503 sin caché. | Pasa con `fetch` sustituido (MOCK). |

## Comprobaciones ejecutadas

```text
npx eslint tests/components/reorder-components.test.tsx tests/components/order-detail-reorder.test.tsx tests/server/orders-reorder-route.test.ts
Resultado: exit 0

npx tsc --noEmit --tsBuildInfoFile 'D:/tallerweb- marketplace/.codex-worktrees/f031-fe78-typecheck.tsbuildinfo'
Resultado: exit 0

npx vitest run tests/components/reorder-components.test.tsx tests/components/order-detail-reorder.test.tsx tests/components/order-list-reorder.test.tsx
Registro previo del informe: 3 archivos, 13 pruebas pasaron. Se conserva como resultado histórico del corte anterior.

node node_modules/vitest/vitest.mjs run tests/components/reorder-components.test.tsx tests/components/order-detail-reorder.test.tsx tests/components/order-list-reorder.test.tsx
Repetición de root el 2026-11-30: 3 archivos, 14 pruebas pasaron; exit 0.

npx vitest run --config vitest.server.config.mts tests/server/orders-reorder-route.test.ts
Resultado: 1 archivo, 4 pruebas pasaron

npx playwright test tests/f031-reorder.e2e.spec.ts --config playwright.f031-reorder.config.ts
Resultado: 1 caso E2E pasó (Edge instalado, MOCK)
```

La E2E nueva `tests/f031-reorder.e2e.spec.ts` usa `page.route` para simular GET del detalle y POST de la ruta BFF, con un pedido `CREADO` sintético y una respuesta parcial. `playwright.f031-reorder.config.ts` inicia solo `next dev` en `127.0.0.1:3110`, activa el flag server-side y selecciona el canal `msedge`; no inicia ni compila Backend. Edge estaba instalado en el equipo; no se descargaron browsers/dependencias. El inventario `npx playwright install --list` no pudo listar la cache administrada porque falta `C:\Users\saire\AppData\Local\ms-playwright\.links`, pero el canal de Edge del sistema ejecutó el caso. Temporales de Node/Edge se dirigieron a D:; el directorio temporal propio se retiró al terminar.

El config general de Playwright no se usó: inicia/builda Backend vecino. La E2E focal no valida la implementación de la ruta BFF, autorización, G6, integración ni despliegue; esos aspectos se cubren parcialmente con tests mock y siguen sin evidencia REAL.

## Límites y pendientes

- Estos resultados son locales/mock; no verifican titularidad, transacción del carrito ni respuesta de G6 real, integración desplegada, CI/CD ni aceptación de Jim.
- La emisión UUID v4 en `Idempotency-Key` coincide con la implementación local de BE #153, pero la spec React/UI consultada sigue en revisión y aún no publica ese header. La homologación de contrato queda pendiente; este informe no la resuelve.
- El CTA ya no aplica una lista local de estados para decidir elegibilidad: `CREADO` también permite intentar reordenar. Esto evita inventar una política visual; la autorización y elegibilidad final deben validarse en backend. La E2E y los tests sólo verifican que se permite el intento con datos sintéticos.
- La respuesta visual separa líneas efectivamente agregadas, ajustes de stock, productos no disponibles y disponibilidad sin confirmar. El último caso se presenta neutralmente y no se describe como agregado ni agotado.
- La evidencia de #77 y #153 existe en ramas de trabajo locales y no implica PR fusionada ni integración REAL. #78 permanece abierta hasta revisión y los gates indicados en el issue.
- No se incluyeron secretos, tokens reales ni PII; el negativo BFF usa un valor sintético sólo para comprobar que `Authorization` se rechaza antes de invocar upstream.
