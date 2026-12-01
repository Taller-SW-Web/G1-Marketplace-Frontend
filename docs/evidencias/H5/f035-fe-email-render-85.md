# Evidencia UI/render server-only — Frontend #85

**Fecha de corte:** 2026-12-01
**Issue:** [TASK-F035-FE-001 / Frontend #85](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/issues/85), abierto y asignado a @saire22 según consulta de GitHub.
**Dependencias:** Frontend #200 y Backend #170 cerradas; Backend #171 sigue abierto y tiene la [PR #463](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/pull/463) abierta; Backend #172 y Frontend #86 siguen abiertas y condicionan integración/QA completa.
**Base:** Frontend develop, SHA 89337357c97fa377e901ee3e86249d328d86d273.
**Rama/worktree:** codex/h5-fe85-email-render, .codex-worktrees/h5-fe85-email-render.

## Contexto y alcance

El issue pide una ShipmentEmailTemplate server-only, props tipadas, HTML/texto determinista, URL segura, escape de campos y ningún request desde el navegador. La spec de componentes React F-035 0.1.0 y la spec visual C-002 0.1.0 siguen **En revisión**. El renderer y las decisiones visuales de este informe son preparación local conforme al contrato C-002 existente, no aprobación de esas specs.

La rama anterior feat/f028-f035-fernando-frontend (f555110) ya contenía una plantilla combinada C-001/C-002 y tests, junto con numerosos cambios de otros issues. El develop actual no trae esa plantilla. Implementé solo el renderer C-002 y sus tests, sin llevar el renderer de confirmación C-001, que corresponde a F-033. La rama y el worktree anteriores se conservaron intactos.

## Implementación local

- src/features/orders/email-templates.tsx: importa server-only; renderiza un HTML estático de una columna y una parte text/plain. No contiene hooks, "use client", fetch, suscripciones, cola ni transporte.
- Props tipadas y mínimas: orderId, etiqueta pública, fecha del evento y campos opcionales de estimación/mensaje aprobado. El renderer no recibe email del destinatario, coordenadas, teléfono, token ni datos de otros pedidos.
- CTA de seguimiento debe usar el origen configurado G1_WEB_ORIGIN y la ruta exacta /mis-pedidos/{orderId}/seguimiento; se rechazan otro origen, credenciales, query, hash, whitespace de borde y URLs inválidas. supportUrl también se limita al mismo origen.
- Valida el formato PED-YYYY-NNNNN, fecha, etiqueta y controles de cabecera. React escapa los nodos de HTML. publicMessage solo debe provenir del catálogo aprobado; el renderer escapa HTML pero no intenta detectar PII dentro de texto arbitrario.
- Estimación ausente se omite; el estado se expresa en texto, incluido “Entregado”. El documento usa viewport y ancho fluido con máximo de 600 px. La marca se presenta textualmente; el logo/frame de C-002 no está aprobado y el fallback sin imágenes debe seguir siendo legible.

Esto solo prepara contenido de C-002. No consume el webhook, no crea una NotificationDelivery, no resuelve el destinatario ni encola/envía correo.

## Pruebas y comandos

La instalación se realizó en este worktree aislado con npm ci --no-audit --no-fund. Un intento sandbox inicial terminó con npm error Exit handler never called!; el intento elevado completó e instaló 212 paquetes. SHA-256 de package-lock.json antes/después: 9DB4B21EC46236267DC5F2D0390903906C4024D24F7F7E3247DB63803161346F (sin cambios).

Comandos ejecutados:

    npm run typecheck
    # exit 0

    npm run test:server -- tests/server/email-templates.test.ts
    # 1 suite passed; 10 tests passed

    npx eslint src/features/orders/email-templates.tsx tests/server/email-templates.test.ts
    # exit 0

Los tests cubren render HTML/texto determinista, viewport/ancho, estado/fecha opcional y entregado, escape de markup, ignorar campos extra privados, URL de tracking/support interna y sin query, rechazo de header injection/fechas inválidas y ausencia de llamadas fetch durante el render. Vitest usa el alias server-only definido por vitest.server.config.mts.

No se enviaron correos y no se probó la apariencia en Gmail/Outlook u otro cliente real. El ancho fluido se verificó en markup, no en una matriz visual responsive aprobada.

## Límites y dependencias

- Backend #172 requiere cierre de I-05: entrega autenticada del webhook, política de reintentos/deduplicación y prueba autorizada. No se afirma integración o envío REAL.
- Frontend #86 debe cubrir QA integral del flujo/casos del correo; este test server no lo sustituye.
- La spec React y los frames C-002 siguen en revisión. La marca textual, la lista final de estados/mensajes públicos y la compatibilidad visual por cliente quedan provisionales hasta revisión.
- No se añadieron llamadas a servicios externos ni se usaron secretos, direcciones o PII reales; los marcadores de test son sintéticos.
- Esta entrega cubre sólo el renderer y sus pruebas. La issue #85 no se considera cerrada; la integración real y el QA transversal conservan sus gates.

**Conclusión:** renderer local C-002 implementado y validado con typecheck, lint focalizado y 10 pruebas server. Quedan fuera la aprobación visual/funcional de las specs en revisión, QA transversal #86 y la integración real condicionada por #172/I-05.
