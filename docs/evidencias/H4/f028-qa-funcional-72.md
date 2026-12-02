# TASK-F028-QA-001 (#72): QA funcional local del historial

**Corte:** 2026-12-01. **Issue:** FE #72 abierto, asignado a `saire22`, cero comentarios; sus dependencias FE #71 y BE #141 están cerradas. Este reporte es evidencia local con mocks; no implica CI, integración con Ventas/G5, despliegue ni cierre del issue.

## Base y entorno

- Worktree/branch local: `codex/f028-fe72-qa-2c402`.
- Base: `2c402a393c136a8399f30a9ab3b6cb19210695ac`, confirmado como `origin/develop` al corte.
- Windows, Node `v22.20.0`, npm `10.9.3`, Vitest `5.0.4`, Playwright `1.64.1`, Edge instalado.
- Dependencias instaladas en esta worktree desde caché offline `D:\tallerweb- marketplace\.codex-worktrees\npm-cache-f032-fe80-current-20261130`; `TEMP`/`TMP` apuntaron a `D:\tallerweb- marketplace\.codex-worktrees\temp-fe72-qa-20261201`.
- Para E2E, `TEMP`, `TMP` y `LOCALAPPDATA` se dirigieron a `D:\tallerweb- marketplace\.codex-worktrees\temp-fe72-local-20261201`. La configuración local [playwright.f028-qa-local.config.ts](../../../playwright.f028-qa-local.config.ts) usa Edge instalado, levanta solo Next en `127.0.0.1:3218` y guarda resultados en D:. No descarga Chromium ni levanta Backend/Docker.
- No se usaron credenciales, datos ni endpoints reales. Las respuestas del componente se generan con `Response` y objetos sintéticos en `tests/components/orders-history.test.tsx`.

## Criterios y resultado

| Criterio de #72 | Cobertura observada | Resultado |
| --- | --- | --- |
| No enviar identidad del cliente desde el navegador | Test existente `no envía identidad del cliente desde el navegador`: verifica URL e init del `fetch` sin `clienteId`, `customerId`, `Authorization` ni identidad del cliente. El componente consume `/api/orders/me` con `page/pageSize` y filtros. | Pasa en suite focal; fixture local. |
| Historial vacío y cero coincidencias | Tests existentes separan el vacío general (CTA a catálogo) del resultado vacío con filtros (acción de limpiar). | Pasa en suite focal; datos sintéticos. |
| 401 debe retirar lista anterior | Test añadido `401 durante una nueva página oculta la lista anterior y ofrece login`: tras cargar la página 0, cambia a otra página, verifica skeleton sin filas antiguas y respuesta 401 con texto de login, sin pedidos ni aviso MOCK retenidos. | Pasa en suite focal; respuesta 401 simulada. |
| Meta, paginación y filtros conservados | Test añadido `la meta y la paginación conservan estado y fechas al avanzar de página`: valida `Mostrando 3–4 de 5`, `Página 2 de 3` y que “Siguiente” genera página 2 conservando `state`, `from` y `to`. | Pasa en suite focal; metadata y navegación sintéticas. |
| Estados visuales y transiciones documentadas | Test añadido de carga pendiente→lista; la suite también cubre lista MOCK, vacío, cero con filtros, fechas inválidas, página fuera de rango, error 503/reintento, 401, respuesta mal formada y enlaces de detalle. | Pasa en suite focal para el componente. No es revisión visual de frames ni prueba de cada viewport/teclado. |

## Comando y resultado

```text
npm exec --offline -- vitest run tests/components/orders-history.test.tsx
RUN v5.0.4
Test Files  1 passed (1)
Tests       16 passed (16)
Exit code   0

npm.cmd --cache 'D:\tallerweb- marketplace\.codex-worktrees\npm-cache-f032-fe80-current-20261130' exec --offline -- playwright test --config=playwright.f028-qa-local.config.ts tests/orders.e2e.spec.ts
3 passed (18.3s), Edge channel, Next local, page.route con fixtures
```

La invocación inicial `npm run test:components -- tests/components/orders-history.test.tsx` no llegó a Vitest porque el shim de Windows no resolvió `vitest` en PATH dentro de esta ruta con espacios. Se utilizó `npm exec --offline` para ejecutar directamente el binario local; la suite terminó satisfactoriamente.

## Límite de E2E, integración y diseño

- `tests/orders.e2e.spec.ts` se ejecutó con [configuración local](../../../playwright.f028-qa-local.config.ts), Edge instalado y `page.route` con fixtures. La primera corrida completa dio 2/3: el flujo principal venció el timeout de 30 s esperando que el botón «Aplicar» quedara estable; el reintento aislado pasó 1/1 y la corrida completa posterior pasó 3/3 en 18,3 s. Se registra la primera flaqueza sin ocultarla; no se cambió el código de producto. Los temporales y el perfil de Edge fueron dirigidos a D:, no se descargó browser, y el único servicio iniciado fue Next local, detenido al terminar.
- Las pruebas de componentes sustituyen el transporte con `fetch` simulado; no validan la API Backend, la sesión/JWT real, la autorización del titular en G5 ni el despliegue. BE #142 continúa bloqueada por I-03 según el estado consultado.
- La vista SPECS V-015 mantiene el enlace Figma como pendiente. No se hizo verificación de frames ni aprobación visual.
- No se editó implementación de producto, API, fixtures compartidos ni configuración de servicios.

## Pendiente

Revisión independiente de los casos y esta ficha; revisión visual/accesibilidad con diseño aprobado; comprobar API/flujo REAL con fuentes autorizadas cuando se libere I-03; conservar evidencia separada de MOCK y REAL. #72 permanece abierto y no se declara completado.

## Revalidación sobre el develop actual

- Base remota usada para la PR: `89337357c97fa377e901ee3e86249d328d86d273`.
- Suite de componentes combinada #72/#74: 16/16 aprobadas.
- E2E focal de historial y filtros, Edge local + fixtures: 2/2 aprobadas con `playwright.f028-qa-local.config.ts`.
- También se intentó la E2E general `tests/orders.e2e.spec.ts`: 2/3 pasaron. El caso combinado que continúa desde detalle hasta seguimiento no encontró el encabezado de seguimiento después del clic. Ese escenario cruza a F-032/#80, cuya PR #209 está en revisión; no se modificó aquí. La PR usa el spec focal para #72/#74 y no presenta ese caso como aprobado.