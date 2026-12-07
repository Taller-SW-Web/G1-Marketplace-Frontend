# TASK-F010-QA-001 — retest de paginación y recuperación en producción

**Issue:** [Frontend #36](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/issues/36)
**Ventana:** 2026-12-07, 00:29–00:50 UTC.
**Origen:** https://g1-marketplace-frontend.vercel.app/catalogo
**Deployment Vercel:** READY dpl_9dievsioRncHS6Z8BKp2yF434nJi.
**Source Frontend del deployment:** 4ebc1aedee88f4c4ce0633ebd207d296db61efe1.

El source de la página sirvió la UI hidratada con el control “Volver a la primera página”. Resultados por la ruta de proxy FE→BFF:

| Acción | Resultado | Request ID |
| --- | --- | --- |
| Página 0, sin sort explícito | HTTP 200/REAL, total 2/2; ord-002 | fee95914-8ad1-4092-8459-95b4ef818905 |
| Siguiente, página 1, sin sort explícito | HTTP 200/REAL; ord-001 | c68aa00a-a09b-449a-a465-25342bcb0e05 |
| Fuera de rango page=2&pageSize=1&sort=NAME_ASC | HTTP 200/REAL; data=[], página 2, total 2, 2 páginas | d90b9e0e-6107-4c52-b236-55cab6840f9c |
| DOM click en “Volver a la primera página” | El handler navegó a page 0, preservando q/pageSize/sort; devolvió ord-002, HTTP 200/REAL | bd83ca53-86c7-4c5a-8f01-948a75a51dbe |

El click Playwright normal expiró esperando estabilidad; un click DOM sí disparó el handler. El mismo request ID bd83ca53... también figura como NAME_ASC página 0 en #34, por lo que este documento no lo cuenta como una solicitud independiente adicional. Enter y Space no cambiaron la URL en este harness; no se considera teclado validado y no se atribuye una causa sin otra evidencia.

No se aporta SHA de Backend ni traza APIM. La evidencia confirma solo este universo de dos productos en el corte probado; el resto de criterios/dependencias de #36 se mantienen sin alterar.
