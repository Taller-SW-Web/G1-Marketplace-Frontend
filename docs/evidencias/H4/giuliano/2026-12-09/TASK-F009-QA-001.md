# TASK-F009-QA-001 — auditoría FE #34, 2026-12-09

Issue: [Frontend #34](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/issues/34), permanece abierta. Rama: `qa/fe34-sort-20261209`. Base revisada: `develop` en `d2a2ea7e3fa783b453004edfa90dac5558d2f891`. Esta evidencia no solicita cierre ni afirma aceptación independiente.

## Resultado por criterio

| Criterio | Resultado de esta rama | Evidencia |
| --- | --- | --- |
| Enviar todos los enums permitidos | `NAME_ASC` y `NAME_DESC` se mantienen al seleccionar, se envían al endpoint de productos y conservan el valor al paginar. | `tests/catalog/criteria-h4.test.ts`, `tests/components/catalog-controls-h4.test.tsx`, `tests/routes/catalog-proxy.test.ts`, `tests/issues/issue-34.spec.ts` |
| Sort inválido no llega al servicio | Hallazgo reproducible en `develop`: el handler API copiaba toda la query al BFF. El proxy ahora permite `sort` solo en el listado y exige un único valor permitido; ante enum inválido, vacío, duplicado o una ruta no-listado responde 400 `INVALID_SORT` sin llamar a `fetch`. La UI también rechaza un enlace inválido antes de pedir productos. | `tests/routes/catalog-proxy.test.ts`, `tests/issues/issue-34.spec.ts` |
| Cambiar sort reinicia `page` | `catalogHref` elimina `page` al elegir sort; «Siguiente» vuelve a enviarlo conservando el sort. | `tests/catalog/criteria-h4.test.ts`, `tests/issues/issue-34.spec.ts` |
| Orden no limitado a la página visible | El contrato UI delega el orden al proveedor/BFF. E2E sintético inspecciona dos páginas completas; otra respuesta deliberadamente desordenada comprueba que FE conserva el orden de cada respuesta y no reordena solo sus tarjetas. | `tests/issues/issue-34.spec.ts` |
| Estados visuales y transiciones | La matriz siguiente documenta estado inicial, ASC/DESC, carga, error/reintento, vacío, enlace inválido, cambio de página e historial. | `tests/issues/issue-34.spec.ts`; regresiones existentes `tests/catalog-h4.spec.ts` y `tests/catalog.spec.ts` |

## Estados y transiciones documentados

| Estado / acción | Señal visible o URL esperada | Origen y cobertura |
| --- | --- | --- |
| Inicial sin `sort` | Selector «Ordenar por» en «Orden del catálogo»; productos y página vienen del proveedor. | `SIMULADA; NO-G6` — E2E local inicia con `page=1`. |
| Seleccionar A → Z | Selector `NAME_ASC` / «Nombre: A a Z»; URL conserva búsqueda/filtros y quita `page`; resultados vuelven a página 1. | `SIMULADA; NO-G6` — componente, URL, API proxy y E2E. |
| Seleccionar Z → A | Selector `NAME_DESC` / «Nombre: Z a A»; URL conserva contexto y quita `page`; resultados vuelven a página 1. | `SIMULADA; NO-G6` — componente, URL, API proxy y E2E. |
| Siguiente / anterior | La URL actualiza `page` y conserva el enum seleccionado; la etiqueta de página sigue la paginación. | `SIMULADA; NO-G6` — E2E comprueba `page=1` y orden conjunto de las dos páginas. |
| Cambio de URL en curso | «Buscando productos…» y skeleton; el selector conserva la elección vigente. | `SIMULADA; NO-G6` — E2E mantiene la respuesta bajo espera. |
| Error de proveedor / timeout | Alerta «El catálogo tardó demasiado en responder…» y botón «Reintentar»; al reintentar se conserva `sort`. | `SIMULADA; NO-G6` — E2E local. La regresión existente `tests/catalog-h4.spec.ts` también cubre retry y preservación de criterios. |
| Respuesta válida sin productos | Estado «No encontramos productos con estos criterios», selector conserva el sort y no se muestra paginación. | `SIMULADA; NO-G6` — E2E local. |
| Enum inválido en URL | Mensaje «Revisa los criterios del catálogo», enlace «Volver al catálogo» y cero solicitudes de productos. | `SIMULADA; NO-G6` — E2E local; request directo al API se rechaza además con 400 sin llamada BFF. |
| Atrás del navegador | Se restauran sort, filtro y página previa en URL y selector. | `SIMULADA; NO-G6` — E2E local. |

Todas las respuestas de los E2E de este informe son fixtures interceptados en el navegador con `X-Catalog-Source: MOCK`. Las pruebas unitarias/API sustituyen `fetch` por dobles locales. Estas pruebas demuestran el contrato del frontend y su proxy; no demuestran el comportamiento desplegado de G6. La suite no llama al BFF real, a staging compartido ni a Production.

## Validaciones locales

Ejecutadas en el clone temporal de FE, rama indicada arriba:

- `npx vitest run tests/catalog/criteria-h4.test.ts tests/catalog/bff-proxy.test.ts tests/routes/catalog-proxy.test.ts tests/components/catalog-controls-h4.test.tsx` — 4 archivos, 79 tests PASS.
- `npx playwright test --config=playwright.fe34.config.ts` — 5 tests PASS en Chromium local y Next dev; endpoints de catálogo interceptados como `MOCK`.
- `npm run typecheck` — PASS.
- `npm run build` — PASS en el clone aislado.
- `npm run lint` — PASS, 0 errores. Quedó un warning ya existente en `src/features/catalog/useCatalog.ts:48` (`react-hooks/exhaustive-deps`); no se tocó ese archivo.

## Evidencia REAL previa y límite conservado

Las observaciones REAL previas quedan separadas de esta cobertura sintética. El [comentario de revalidación del 27/11](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/issues/34#issuecomment-7221131044) registra una respuesta REAL del BFF con **dos productos homónimos** en secuencia `ord-002 → ord-001`. El [retest de UI publicado](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/issues/34#issuecomment-7227808151) observó dos páginas con tamaño 1, pero el DOM no mostró «Ordenar por» en ese corte; no se pudieron probar ambos enums ni el reset desde la UI.

El 09/12 Giuliano comunicó una comprobación manual en el [Preview `d2a2ea7`](https://g1-marketplace-frontend-b5cb5pzcq-andres-projects-3859b690.vercel.app): el selector «Ordenar por» era visible y estaba en A → Z; la respuesta mostraba `sort=NAME_ASC`, `page.number=0` y `productId=g6-qa-marketplace-ord-002`. La búsqueda con filtros adicionales quedó en **un resultado**. Esto acredita la visibilidad del control y el parámetro para esa respuesta observada; no acredita desempate ni continuidad. En el reporte no se añaden status, headers, request ID ni capturas que no fueron entregados aquí.

**Esas dos filas no prueban orden global del conjunto, desempate global por ID ni continuidad universal entre páginas; la observación más reciente, de una fila visible, tampoco. El criterio REAL/UI queda INCONCLUSIVE.** No repetí solicitudes al entorno publicado ni inferí el SHA servido. BE #56 cerrada y FE #33 integrada no equivalen a aceptar este gate QA.

## Paso manual pendiente para el Preview de QA

La primera verificación parcial ya fue comunicada por Giuliano; no hace falta repetirla. Para continuar el gate REAL, puede usar el mismo Preview de solo lectura de `develop`: <https://g1-marketplace-frontend-b5cb5pzcq-andres-projects-3859b690.vercel.app>.

1. En DevTools → Network, activar Preserve log y filtrar `api/catalog/products`.
2. Abrir `/catalogo?q=G6%20QA%20Marketplace%20Desempate&pageSize=1&page=1` sin filtros estrechos; confirmar que aparezcan los dos resultados del dataset QA, el selector y página 2 de 2.
3. Elegir «Nombre: A a Z». Registrar URL, status, `X-Catalog-Source`, `X-Request-Id`, `Cache-Control`, `page.number/size/totalElements/totalPages`, `data[].name` y `data[].productId`. Debe quitarse `page` de la URL y mostrarse página 1. Pulsar «Siguiente» y registrar la página 2 con el sort conservado.
4. Repetir desde página 2 con «Nombre: Z a A» y «Siguiente».
5. En otra pestaña abrir la misma ruta con `&sort=PRICE_ASC`; guardar la alerta y comprobar que no haya `GET /api/catalog/products`.
6. Guardar capturas de la selección/paginación y de Network → Headers/Response. Etiquetar cada caso con su `X-Catalog-Source`. Si no es `REAL`, la ejecución solo cuenta como simulación; no usarla para afirmar la garantía G6.

El conjunto de prueba disponible sigue siendo de dos filas; incluso una ejecución satisfactoria sobre él valida esa muestra y no una garantía global/universal. Registrar aparte cualquier confirmación contractual de G6 sobre ID ascendente en empate y continuidad del dataset publicado.
