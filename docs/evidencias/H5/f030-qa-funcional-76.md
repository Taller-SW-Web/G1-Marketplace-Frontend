# Evidencia QA funcional local/MOCK — F-030 · Frontend #76

**Corte:** 2026-12-03 14:18, hora de Lima (-05:00). **Estado:** FE #76 permanece abierta. **Rama:** `feat/f030-qa-retest`. **SHA base revisado:** `origin/develop` en `2d2eb4a0a3d629900b0fae59651249289f28a4ba`.

FE #210 ya integró la implementación y pruebas base de detalle. FE #219/#220 son fichas de evidencia separadas para F-028/F-029; SPECS #31 continúa en revisión y cubre trazabilidad documental. Esta ficha documenta únicamente F-030.

## Cobertura F-030

La inspección encontró dos brechas concretas en tests: detalle no tenía cobertura focal de carga→error→reintento ni una matriz de estados para la línea de progreso; el BFF no tenía una aserción específica para conservar las denegaciones de titular 403/404 del detalle. Añadí pruebas de regresión focales en los tests de componente/BFF. No cambié código de producto ni la ficha F-028/F-029.

| Criterio | Caso observado | Resultado |
| --- | --- | --- |
| Snapshot histórico de fecha/total, sin refrescar catálogo | Respuesta sintética de `PED-2026-00001`, total `PEN 139,90`, fecha `2026-11-26T15:00:00Z`. Las llamadas inicial y de reintento son únicamente `/api/orders/{id}`. | **LOCAL/MOCK — PASS** |
| 403/404 para pedido ajeno | La vista muestra “Pedido no disponible”, sin mostrar el ID ni enlace “Ver seguimiento”. El BFF conserva el status y `Cache-Control: no-store`. | **LOCAL/MOCK — PASS** para ambos códigos |
| Carga/error/reintento | Se anuncia carga, presenta el error 503, ofrece “Reintentar” y luego presenta el snapshot recibido. | **LOCAL/MOCK — PASS** |
| Estado y línea de progreso | Se comprueba el paso actual para `CREADO`, `PAGADO`, `PREPARANDO`, `EN_PREPARACION`, `EN_TRANSITO`, `DESPACHADO`, `ENTREGADO`; `ANULADO` presenta su nota sin una línea activa. | **LOCAL/MOCK — PASS** |

Los datos se generan con `Response` y `vi.stubGlobal("fetch", ...)`. La prueba no valida autorización, snapshot de Ventas/G5, viewport responsive ni despliegue real.

## Comandos y resultados

Windows, Node `v22.20.0`, npm `10.9.3`, Vitest `5.0.4`, Playwright `1.64.1`.

```text
node_modules\.bin\vitest.cmd run tests\components\order-detail-display.test.tsx -t "raw Ventas summary|detail returns|F-030"
Test Files  1 passed (1)
Tests       12 passed | 10 skipped (22)
Exit code   0

node_modules\.bin\vitest.cmd run --config vitest.server.config.mts tests\server\orders-detail-route.test.ts -t "detail backend|F-030"
Test Files  1 passed (1)
Tests       3 passed | 8 skipped (11)
Exit code   0
```

Los filtros aíslan el detalle F-030; los casos de seguimiento F-032 compartidos quedaron omitidos.

## E2E, REAL y aceptación pendiente

- **E2E — NOT_RUN:** el checkout conserva `.next/dev/lock` y no había listener verificable en `3218`, `3219` ni `3101`. Como no pude confirmar quién es dueño del lock/servidor, no inicié otro Next, no borré locks ni detuve procesos.
- **REAL — NOT_RUN:** no se llamó a G5, Ventas ni servicios reales; no se usaron credenciales, Docker o PostgreSQL. Tampoco se desplegó.
- FE #75 y BE #149 siguen abiertas; la dependencia operativa #200 está cerrada. La aceptación que falta es su propio DoD y el cierre intermodular: verificar con Ventas/G5 autorizado el snapshot histórico y el aislamiento propietario/no propietario, guardar request/response sanitizados y comprobar el SHA desplegado con revisión independiente. Esta evidencia MOCK no las cierra ni cierra #76.

No actualicé las issues #75/#149 ni SPECS #31. Las PRs de evidencia #219/#220 son cortes hermanos separados; la integración base permanece en #210.
