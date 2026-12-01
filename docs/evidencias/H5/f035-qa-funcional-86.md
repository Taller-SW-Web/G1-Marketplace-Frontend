# Evidencia QA funcional local/mock — Frontend #86

**Corte:** 2026-12-01
**Issue:** Frontend #86 (`TASK-F035-QA-001`), abierto y asignado a `saire22`; la PR parcial apilada es [#208](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/pull/208), con base en #207.
**Worktree/rama:** `.codex-worktrees/h5-fe86-qa-current`, `codex/h5-fe86-qa-pr`.
**Base de código:** `codex/h5-fe85-email-render` en `1352a18eee3df4d1504eeb087bf4bb73cc3bdd45` ([PR #207](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/pull/207)); su base `develop` es `89337357c97fa377e901ee3e86249d328d86d273`.
**Tipo de evidencia:** local/mock, sin envío de correo, credenciales ni datos personales reales.

## Base apilada y dependencias

El develop actual de Frontend está en 89337357 y aún no contiene el renderer C-002. La PR #207 agrega ese renderer y apunta a develop. Esta rama de QA parte del head de la PR #207, para que su diferencia incluya únicamente la prueba de la cookie BFF y esta evidencia, sin duplicar el renderer. Cuando #207 se integre, habrá que cambiar la base de la PR de #86 a develop.

El issue #86 permanece abierto y pide pruebas propias con fixtures, más evidencia real separada. FE #85 está abierta mediante PR #207; Backend #170 está cerrada; Backend #171 sigue abierta con PR #463; Backend #172 sigue abierta por I-05/G-MAIL; Backend #173 está cerrada. La spec React/C-002 sigue en revisión, por lo que las pruebas locales no equivalen a aprobación visual ni a cierre intermodular.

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

**Reejecución tras apilar sobre PR #207 (01/12/2026):** FE #86 quedó sobre el head 1352a18 de #85, basado en develop 89337357. Se repitieron las suites server (13/13) y de componentes (6/6), y `npm run typecheck` terminó con exit 0. No se ejecutó la suite completa, E2E de navegador ni cliente de correo. Sigue siendo evidencia LOCAL/MOCK.

## Criterios y alcance comprobado

| Criterio | Evidencia | Clasificación y límite |
|---|---|---|
| Renderer C-002 determinista y texto/HTML equivalente | `tests/server/email-templates.test.ts` compara dos renders, revisa subject, contenido HTML/texto y viewport/ancho del markup. | LOCAL/MOCK. No es render en Gmail/Outlook ni cliente real. |
| Privacidad y escape | Datos sintéticos de teléfono, nombre, coordenadas y token extra no aparecen en HTML/texto; el markup de prueba se escapa. | LOCAL/MOCK para los valores del fixture; no es auditoría general de todas las fuentes de payload. |
| CTA interno de tracking/soporte | El renderer valida origen y ruta interna, rechaza origen externo, otro pedido o query en tracking y origen externo de soporte. | LOCAL/MOCK. Figma/C-002 sigue en revisión; no se hizo clic desde email real. |
| Fecha opcional/entregado | Pruebas omiten estimación ausente y no inventan fecha al representar Entregado. | LOCAL/MOCK, cobertura de esos ejemplos; no recorre todos los estados del contrato. |
| No requests desde browser/proveedor durante render | El test sustituye `fetch` y verifica cero llamadas. | LOCAL/MOCK; el renderer no encola ni entrega correo. |
| BFF restringe cookie de tracking | `tests/server/orders-detail-route.test.ts` verifica forwarding de cookie sintética válida `__Host-g1_session`, excluye cookie analítica/Authorization y conserva `202`/`no-store`. | LOCAL/MOCK con fetch sustituido. No autentica contra backend real. |
| Pedido no disponible no muestra datos/enlaces | `tests/components/order-detail-display.test.tsx` verifica respuestas mock 403/404 para detalle y tracking. | LOCAL/MOCK. No prueba ownership de extremo a extremo. |
| Evento repetido = una entrega lógica | La PR Backend #463 registra persistencia de NotificationDelivery en PostgreSQL 16 temporal (4/4 pruebas). | Evidencia DB local separada, no envío ni replay completo del flujo de correo. Ver [PR Backend #463](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/pull/463); sigue abierta y no acredita envío de correo. |

## Pendientes y frontera REAL

- No hay en estas suites una ejecución integrada que fuerce error del proveedor y luego verifique el estado real del pedido. El renderer no envía correo y la prueba PostgreSQL #171 valida persistencia aislada. Por tanto no se afirma que el flujo real conserve estado ante fallo de correo.
- El BFF reenvía una sesión sintética válida y los componentes responden neutralmente a 403/404 mock. No se probó sesión real ni autorización/ownership conjunta contra backend integrado.
- BE #172/I-05/G-MAIL sigue bloqueando evento autenticado, integración del transporte y verificación de entrega. No se llamaron Ventas, G-MAIL, Brevo, staging ni producción; no se usaron buzones ni secretos.
- No se ejecutó E2E de navegador ni cliente de correo. Las pruebas son unitarias/componentes con fixtures; el viewport/ancho del correo se inspecciona en el markup, no con screenshot en clientes reales.
- La spec React/C-002 permanece En revisión. No se afirma aprobación visual, cierre del issue ni integración REAL.

## Estado local

Cambios propios de esta rama: `tests/server/orders-detail-route.test.ts` y este informe. El renderer de #85 es el commit base; no se modificó código de producto. Commit `0a394d50a3a503bd4a53c6645d8167fbfcd1459c` está publicado en la PR #208. La PR no cierra #86.
