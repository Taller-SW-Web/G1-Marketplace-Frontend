# Evidencia QA funcional F-032 — Frontend #80

- **Corte:** 1 de diciembre de 2026 (Lima, UTC−5).
- **Issue:** Frontend #80, TASK-F032-QA-001; abierto y asignado a saire22. El PR asociado presenta esta etapa QA y no cierra el issue.
- **Rama:** codex/f032-fe80-qa-current-20261201.
- **Base:** develop 89337357c97fa377e901ee3e86249d328d86d273.
- **Alcance:** comprobaciones locales con datos sintéticos y dobles. El E2E intercepta el seguimiento en el navegador. No se consultaron credenciales ni servicios externos.

## Contexto y dependencias

F-032 presenta al comprador el estado público e hitos del despacho. La interfaz debe separar una respuesta 202 informativa de un error 503 recuperable, ocultar el seguimiento de pedidos no disponibles y no mostrar información de repartidor, teléfono, mapa ni coordenadas. La API del navegador debe pasar sólo la sesión validada al BFF, sin usar tokens alternativos.

La implementación propia FE #79 y BE #157 están cerradas. La integración real de TASK-F032-INT-001 / Backend #158 continúa pendiente de I-03 e I-06; por eso esta evidencia no afirma titularidad comprobada contra Ventas/Despacho ni un despliegue real.

## Casos comprobados

| Criterio | Evidencia | Resultado |
| --- | --- | --- |
| Carga inicial y transición a seguimiento disponible. | Componente; fetch simulado. | PASS |
| 202 se representa como estado informativo y permite actualización manual. | Componente; respuesta simulada. | PASS |
| Dos activaciones de actualizar en un mismo ciclo de React producen una única consulta adicional; no se muestran controles durante la consulta y un rerender no agrega otra llamada. | Componente; fetch simulado. | PASS. No acredita single-flight ante llamadas concurrentes externas. |
| 503 conserva el estado de error recuperable; el siguiente intento ocurre después del clic de reintento. | Componente; respuesta simulada. | PASS |
| 401 muestra sesión vencida, limpia el identificador del contenido visible y ofrece inicio de sesión con retorno fijo a /mis-pedidos. | Componente y E2E; respuesta simulada. | PASS |
| 403/404 no muestran ID, tracking ni enlace al detalle; 404 no ofrece reintento. | Componente; respuestas simuladas. | PASS |
| El BFF mantiene 202/503, usa no-store, reenvía sólo la cookie G1 validada, no usa Authorization como alternativa y no reenvía cookies ausentes o malformadas. | Pruebas de ruta; fetch simulado. Incluye 404 y fallo de red. | PASS |
| El timeline no presenta campos sintéticos de conductor, teléfono, latitud, longitud o mapa. | Componente y E2E móvil, con fixture. | PASS |
| En viewport móvil 390×844, el timeline no presenta overflow horizontal. | Playwright Edge, ruta interceptada con fixture. | PASS |

## Ejecuciones locales

- Componentes: npm run test:components -- --configLoader runner tests/components/order-detail-display.test.tsx — 13/13 pruebas.
- BFF: npm run test:server -- --configLoader runner tests/server/orders-detail-route.test.ts — 8/8 pruebas.
- Typecheck: npm run typecheck -- --tsBuildInfoFile con el archivo incremental temporal bajo D: — PASS.
- E2E focal: Playwright con playwright.f032-qa-local.config.ts, dos pruebas de seguimiento — 2/2. La configuración levanta Next local en 127.0.0.1:3218; las respuestas de tracking son fixtures interceptados, el origen BFF apunta a loopback sin servicio y temporales, caché y navegador se ubicaron en D:.
- git diff --check — PASS.

No se cuenta ninguna ejecución anterior que terminara antes de completar. Estas pruebas son locales/MOCK y no comprueban la integración con otro módulo.

## Cambio incluido

Se distingue UNAUTHENTICATED de los errores recuperables: la pantalla informa que venció la sesión y ofrece volver al login con returnTo fijo a /mis-pedidos. No conserva el ID de pedido en el enlace de retorno. Se añadieron pruebas de componente y E2E para esta transición.

## Límites y pendientes

- No hubo llamada REAL a Ventas o Despacho ni prueba de titularidad entre dos sesiones. El gate permanece en #158 / I-03 / I-06.
- No se probó en un despliegue ni en dispositivos físicos; el E2E usa fixtures.
- La spec UI y el texto actual difieren: la spec dice “Aún estamos preparando tu pedido”; la pantalla dice “El pedido aún no está en despacho”. Requiere revisión de Jim/diseño antes de cambiar la copia.
- La evidencia automatizada no sustituye revisión manual de teclado, foco, contraste y frames aprobados.
- Issue #80 queda abierto para revisión independiente y para completar los casos que requieran integración homologada. No usar esta ficha ni los mocks para cerrar el gate REAL.

## Archivos del cambio

Pruebas de componentes y BFF, E2E focal, configuración Playwright local, ajuste de presentación de sesión vencida y esta ficha. No se modifica package.json ni package-lock.json.