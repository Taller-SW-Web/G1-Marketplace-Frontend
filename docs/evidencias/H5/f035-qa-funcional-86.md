# Evidencia QA funcional local/mock — Frontend #86

**Corte:** 2026-12-02
**Issue:** Frontend #86 (`TASK-F035-QA-001`), abierto y asignado a `saire22`; la PR parcial [#208](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/pull/208) ahora apunta a `develop`.
**Worktree/rama:** `.codex-worktrees/h5-fe86-qa-current`, `codex/h5-fe86-qa-pr`.
**Base de código:** `develop` en `f87705c14218bb69ccbea17f1e600010110d471d` (corte actual). La PR #207 es contexto histórico; su contenido ya forma parte del historial de `develop`.
**Tipo de evidencia:** local/mock, sin envío de correo, credenciales ni datos personales reales.

## Base apilada y dependencias

La rama de QA se originó apilada sobre el head de la PR #207. Luego de integrarse sus cambios en `develop`, se incorporó `develop` a esta rama con un merge normal. La base efectiva de la PR #208 ahora es `develop`; #207 queda como contexto histórico, sin duplicar su renderer en el diff de QA.

El issue #86 permanece abierto y pide pruebas propias con fixtures, más evidencia real separada. FE #85 se integró en `develop` mediante PR #207, que aquí queda como contexto histórico; Backend #170 está cerrada; Backend #171 sigue abierta con PR #463; Backend #172 sigue abierta por I-05/G-MAIL; Backend #173 está cerrada. La spec React/C-002 sigue en revisión, por lo que las pruebas locales no equivalen a aprobación visual ni a cierre intermodular.

## Comandos y resultados

Dependencias instaladas solo en esta worktree, con cache y temporales en D:

```powershell
npm ci --prefer-offline --cache 'D:\tallerweb- marketplace\.codex-worktrees\npm-cache-f035-fe86-qa-current-20261201' --no-audit --no-fund
```

Resultado: exit `0`, 212 paquetes añadidos. SHA-256 de `package-lock.json`: `9DB4B21EC46236267DC5F2D0390903906C4024D24F7F7E3247DB63803161346F`, igual al artefacto revisado en la worktree antigua. No hubo cambio de `package.json` ni `package-lock.json`.

Pruebas server/local:

```powershell
npm run test:server -- tests/server/email-templates.test.ts tests/server/orders-detail-route.test.ts
```

Resultado: exit `0`, 2 archivos, 13/13 pruebas. La primera ejecución sin escalación no llegó a iniciar: Vitest no pudo crear el API token en `.tmp` ni en `node_modules`; la repetición con permiso puntual pasó, usando TEMP/TMP/LOCALAPPDATA/SWC cache bajo D:.

Pruebas de componentes:

```powershell
npm run test:components -- tests/components/order-detail-display.test.tsx
```

Resultado: exit `0`, 1 archivo, 6/6 pruebas. También se ejecutó con temporales/cache bajo D:.

**Reejecución sobre `develop` (02/12/2026):** luego del merge normal de `origin/develop` (`f87705c`), `npm run test:server -- tests/server/email-templates.test.ts tests/server/orders-detail-route.test.ts` terminó con exit 0 (2 archivos, 20/20 pruebas) y `npm run typecheck -- --incremental false` terminó con exit 0. No se ejecutó la suite completa, E2E de navegador ni cliente de correo. Sigue siendo evidencia LOCAL/MOCK.

## Criterios y alcance comprobado

| Criterio | Evidencia | Clasificación y límite |
|---|---|---|
| Renderer C-002 determinista y texto/HTML equivalente | `tests/server/email-templates.test.ts` compara dos renders, revisa subject, contenido HTML/texto y viewport/ancho del markup. | LOCAL/MOCK. No es render en Gmail/Outlook ni cliente real. |
| Privacidad y escape | Datos sintéticos de teléfono, nombre, coordenadas y token extra no aparecen en HTML/texto; el markup de prueba se escapa. | LOCAL/MOCK para los valores del fixture; no es auditoría general de todas las fuentes de payload. |
| CTA interno de tracking/soporte | El renderer valida origen y ruta interna, rechaza origen externo, otro pedido o query en tracking y origen externo de soporte. | LOCAL/MOCK. Figma/C-002 sigue en revisión; no se hizo clic desde email real. |
| Fecha opcional/entregado | Pruebas omiten estimación ausente y no inventan fecha al representar Entregado. | LOCAL/MOCK, cobertura de esos ejemplos; no recorre todos los estados del contrato. |
| No requests desde browser/proveedor durante render | El test sustituye `fetch` y verifica cero llamadas. | LOCAL/MOCK; el renderer no encola ni entrega correo. |
| Forwarding de sesión para tracking (FE #86) | El caso nuevo de `tests/server/orders-detail-route.test.ts` reenvía la cookie sintética válida `__Host-g1_session` al backend simulado y recibe respuesta HTTP 200. | LOCAL/MOCK con `fetch` sustituido. No autentica contra backend real. |
| Tracking aún no disponible | Un caso separado en `tests/server/orders-detail-route.test.ts` conserva la respuesta backend `202` y `Cache-Control: no-store` cuando el tracking no está listo. | LOCAL/MOCK. Este caso no es el test de forwarding 200 de `__Host-g1_session`. |
| Fallback de Authorization (FE #80 / PR #209) | La prueba ya integrada por #209 en `tests/server/orders-detail-route.test.ts` comprueba por separado que el BFF usa la sesión recibida y no crea un fallback de Authorization. | LOCAL/MOCK con `fetch` sustituido. Pertenece a la cobertura de #209, no al nuevo caso de cookie `__Host-g1_session` de #86. |
| Pedido no disponible no muestra datos/enlaces | `tests/components/order-detail-display.test.tsx` verifica respuestas mock 403/404 para detalle y tracking. | LOCAL/MOCK. No prueba ownership de extremo a extremo. |
| Evento repetido = una entrega lógica | La PR Backend #463 registra persistencia de NotificationDelivery en PostgreSQL 16 temporal (4/4 pruebas). | Evidencia DB local separada, no envío ni replay completo del flujo de correo. Ver [PR Backend #463](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/pull/463); sigue abierta y no acredita envío de correo. |

## Pendientes y frontera REAL

- No hay en estas suites una ejecución integrada que fuerce error del proveedor y luego verifique el estado real del pedido. El renderer no envía correo y la prueba PostgreSQL #171 valida persistencia aislada. Por tanto no se afirma que el flujo real conserve estado ante fallo de correo.
- El BFF reenvía una sesión sintética válida y los componentes responden neutralmente a 403/404 mock. No se probó sesión real ni autorización/ownership conjunta contra backend integrado.
- BE #172/I-05/G-MAIL sigue bloqueando evento autenticado, integración del transporte y verificación de entrega. No se llamaron Ventas, G-MAIL, Brevo, staging ni producción; no se usaron buzones ni secretos.
- No se ejecutó E2E de navegador ni cliente de correo. Las pruebas son unitarias/componentes con fixtures; el viewport/ancho del correo se inspecciona en el markup, no con screenshot en clientes reales.
- La spec React/C-002 permanece En revisión. No se afirma aprobación visual, cierre del issue ni integración REAL.

## Estado local

Cambios propios de esta rama: `tests/server/orders-detail-route.test.ts` y este informe. La base de la PR #208 es `develop`; #207 se conserva como contexto histórico y su renderer ya forma parte de la base. No se modificó código de producto. La PR sigue abierta y no cierra #86.
