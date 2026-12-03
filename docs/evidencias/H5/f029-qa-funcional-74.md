# Evidencia QA funcional local/MOCK — Frontend #74

- **Corte:** 2026-12-01 (hora local del entorno).
- **Issue:** [TASK-F029-QA-001 / Frontend #74](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/issues/74): abierto, asignado a `saire22`, 0 comentarios; no se localizó PR para el identificador de tarea.
- **Dependencias:** FE #73 y BE #145 cerradas; BE #146 continúa abierta/bloqueada por I-03.
- **Base:** Frontend `origin/develop`, `2c402a393c136a8399f30a9ab3b6cb19210695ac` (HEAD/base exactos al inicio de esta tarea).
- **Rama/worktree:** `codex/f029-fe74-qa-2c402`, `.codex-worktrees/f029-fe74-qa-2c402`.
- **Alcance:** validación local de UI con fixtures y API interceptada. Sin credenciales, pedidos/endpoints reales, G5, staging ni producción.

## Entorno y ejecución

- Windows; Node `v22.20.0`, npm `10.9.3`, Vitest `5.0.4`, Playwright `1.64.1`, Chrome `158.0.8127.37`.
- `npm ci --offline --cache 'D:\tallerweb- marketplace\.codex-worktrees\npm-cache-f032-fe80-current-20261130' --no-audit --no-fund`: completó con 220 paquetes en un minuto. `TEMP`/`TMP` se dirigieron al directorio temporal en D:. No se usó red.
- Suite de componente: `npm exec --offline -- vitest run tests/components/orders-history.test.tsx` — 1 archivo, **13/13 pruebas aprobadas**.
- E2E: `npm exec --offline -- playwright test --config=playwright.f029-qa.config.ts tests/orders.e2e.spec.ts` — **3/3 aprobadas en 30,6 s**. La configuración usa Chrome instalado, inicia solo Next en `127.0.0.1:3101` y la spec intercepta `/api/orders/**` con fixtures. TEMP/TMP y perfil local se dirigieron a D:.

## Criterios de #74

| Criterio | Cobertura observada | Resultado y límite |
| --- | --- | --- |
| Rango invertido no consulta | `F-029 blocks an inverted or over-one-year range before navigation`: `Desde 2026-10-11`, `Hasta 2026-10-10`; no navega y el `fetch` permanece en la llamada inicial de carga. | LOCAL/MOCK, componente aprobado. No llega a Backend/Ventas. |
| Rango de más de un año no consulta | En la misma prueba, `2025-10-01` a `2026-10-02`; muestra validación, no navega y el `fetch` permanece en una llamada. | LOCAL/MOCK, componente aprobado. |
| Cero resultados se puede limpiar | `F-029 explains empty filtered results and clears filters from the zero state`; un fixture vacío muestra el estado diferenciado y “Limpiar filtros”, que navega a `/mis-pedidos?page=0`. | LOCAL/MOCK, componente aprobado; no acredita resultados de Ventas. |
| El día local no cambia al serializar | `F-029 applies state and date filters from page zero without shifting the selected calendar day`; la fecha `2026-10-10` para inicio/fin se conserva como `from=2026-10-10&to=2026-10-10`. El E2E fixture comprueba el mismo query al interceptar el BFF. | LOCAL/MOCK aprobado para el valor seleccionado `YYYY-MM-DD`; no valida una zona horaria o contrato upstream real. |
| Estados/transiciones aplicables | La suite componente cubre filtro aplicado, rango inválido, cero con filtros, limpiar, 503/reintento, 401 y respuesta malformada. E2E fixture cubre aplicar filtros, avanzar a detalle/seguimiento, sesión vencida 401 y detalle ajeno neutral 404. | LOCAL/MOCK aprobado. No es revisión visual aprobada ni cobertura de cada viewport/teclado. |

La aserción de llamada única se añadió selectivamente a la prueba existente: confirma que al aplicar cualquiera de los rangos inválidos no se emite una consulta adicional. Los casos y el E2E son sintéticos; `page.route` intercepta la API.

## Integración y límites

La consulta de fecha descrita por las pruebas solo comprueba el estado y serialización del frontend/BFF local. No se habilita ni declara soporte REAL de `from/to` en Ventas. BE #146 sigue bloqueada por I-03 y queda fuera de este QA local.

No se ejecutaron Backend, CI, integración G5, pruebas en staging/producción ni revisión visual independiente. V-015/Figma y aceptación visual continúan pendientes. #74 permanece abierto; este resultado local no cierra integración ni el issue.

## Revalidación sobre el develop actual

- Base remota usada para la PR: `89337357c97fa377e901ee3e86249d328d86d273`.
- Suite de componentes combinada #72/#74: 16/16 aprobadas.
- E2E focal de rangos inválidos y consultas, Edge local + fixtures: 2/2 aprobadas con `playwright.f028-qa-local.config.ts`.
- Las validaciones son locales/MOCK. La integración real de filtros con Ventas continúa bloqueada por I-03; el resultado no cierra #74.

## Revalidación focal de filtros F-029 · corte 2026-12-03

**Fecha/hora Lima:** 2026-12-03 14:06 (-05:00). **Rama:** `feat/f029-qa-retest`. **Base remota verificada:** `origin/develop` en `2d2eb4a0a3d629900b0fae59651249289f28a4ba`. FE #210 ya integró la implementación y evidencia base; FE #219 es el retest separado de la ficha F-028 y no sustituye esta ficha #74.

### Revisión y casos F-029

- Desde el corte anterior, `OrdersHistory` recibió en #211 la prop opcional `reorderEnabled`, desactivada por defecto. La comparación no mostró cambios en `OrdersFilterForm` ni `filters.ts`; no se observó regresión local de filtros. No se cambió código de producto ni la ficha F-028.
- **LOCAL/MOCK — PASS, filtro de estado y fechas combinados:** `F-029 applies state and date filters from page zero without shifting the selected calendar day` combina `PAGADO` con `Desde/Hasta=2026-10-10` y verifica la ruta `/mis-pedidos?page=0&state=PAGADO&from=2026-10-10&to=2026-10-10`. El día calendario se conserva en `YYYY-MM-DD`.
- **LOCAL/MOCK — PASS, rangos inválidos:** `F-029 blocks an inverted or over-one-year range before navigation` verifica `2026-10-11` → `2026-10-10` y `2025-10-01` → `2026-10-02`; ambos muestran error, no navegan y dejan el `fetch` en la solicitud inicial, sin consulta adicional.
- **LOCAL/MOCK — PASS, cero resultados y limpieza:** `F-029 explains empty filtered results and clears filters from the zero state` muestra el mensaje vacío para resultados filtrados y “Limpiar filtros” vuelve a `/mis-pedidos?page=0`.
- La regla local permite hasta un año calendario y rechaza fechas iniciales posteriores a las finales. Estos tests comprueban la validación y serialización del frontend; no acreditan que Ventas/G5 acepte o aplique `from/to`.

### Comandos y resultados de componente

Entorno local: Windows, Node `v22.20.0`, npm `10.9.3`, Vitest `5.0.4`.

```text
node_modules\.bin\vitest.cmd run tests\components\orders-history.test.tsx -t "F-029"
Test Files  1 passed (1)
Tests       3 passed | 13 skipped (16)
Exit code   0

node_modules\.bin\vitest.cmd run tests\components\orders-history.test.tsx
Test Files  1 passed (1)
Tests       16 passed (16)
Exit code   0
```

La segunda ejecución es la suite compartida #72/#74; aquí se registran solo sus tres casos F-029 y su conteo total, sin reasignar los casos F-028.

### E2E e integración

- **E2E de este corte — NOT_RUN:** el test aislado disponible está en `tests/f028-f029-qa.e2e.spec.ts` y `playwright.f028-qa-local.config.ts` usa `127.0.0.1:3218`. El checkout conserva `.next/dev/lock`; no se observó un listener disponible en `3218`, `3219` ni `3101`. Como no se pudo confirmar la titularidad del lock/servidor, no se inició otro Next, no se eliminó el lock y no se detuvo ningún proceso.
- La evidencia **2/2 E2E del corte 2026-12-01** arriba permanece histórica; no se presenta como una corrida de este corte.
- **REAL — NOT_RUN:** no se llamó Backend, G5 ni a servicios reales; no se usaron secretos, Docker o PostgreSQL. La integración de fechas con Ventas sigue pendiente por I-03, al igual que el despliegue y la revisión independiente. #74 permanece abierta.

Este corte es LOCAL/MOCK y complementa la trazabilidad SPECS #31. No cubre integración real ni cierra #74.
