# TASK-F008-QA-001 — QA funcional de filtros (2026-12-09)

Issue: [Frontend #32](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/issues/32), continúa abierta. Este registro no declara aprobación independiente ni cambia su estado.

## Corte auditado

- `develop` revisada: `d2a2ea7e3fa783b453004edfa90dac5558d2f891`.
- Rama de esta evidencia: `qa/fe32-functional-audit-20261209`.
- FE #31 ya está integrado por Frontend #124; BE #52 está cerrado. No se reimplementó el filtro.
- La guía local de Next.js 16.4.5 `preserving-ui-state.md` y la guía de navegación App Router se leyeron antes de tocar las pruebas.

## Resultado por criterio

| Criterio | Evidencia y capa | Resultado |
| --- | --- | --- |
| Rango invertido no consulta productos | `tests/catalog/criteria-h4.test.ts`, `tests/components/catalog-controls-h4.test.tsx` y E2E `H4 invalid ranges never call products`: mínimo 20, máximo 10, alerta visible, sin solicitudes a `/api/catalog/products`. | PASS **SIMULADA; NO-G6**. La validación bloquea antes de hablar con el proveedor. Observación REAL manual muestra alerta y Aplicar deshabilitado, pero Network aún requiere filtro para confirmar cero solicitudes de productos. |
| Aplicar conserva búsqueda y orden | `criteria-h4.test.ts`, `catalog-controls-h4.test.tsx` y E2E `H4 filters apply combined criteria through Next and BFF`: conserva `q=running` y `sort=NAME_DESC`, aplica categoría/marca/precio y limpia la página anterior. | PASS **SIMULADA; NO-G6**. El retest REAL del Preview también conservó la búsqueda y el orden. |
| Cancelar en móvil descarta el borrador | E2E `H4 mobile can apply price without either master and restores applied draft after cancel`: cambia el borrador, pulsa Escape, comprueba URL sin cambios y recupera el último valor aplicado al reabrir. | PASS **SIMULADA; NO-G6**. No se afirma un retest REAL móvil. |
| Escape y restauración de foco | E2E anterior y `H4 mobile modal traps focus, cancels its draft and applies only explicitly`: título recibe foco inicial, Tab queda dentro, Escape cierra y devuelve foco a Filtros; Apply cierra y devuelve foco a resultados. | PASS **SIMULADA; NO-G6**. |
| Estados visuales y transiciones | La documentación funcional existente describe panel de escritorio, diálogo móvil, borrador, aplicación, validación, carga/error/reintento, vacío y recuperación en [CATALOGO-H4.md](../../../../CATALOGO-H4.md). La matriz siguiente enumera la transición para esta QA. | Documentado; estados funcionales cubiertos por las suites pertinentes. |

### Matriz visual y transiciones

| Estado | Presentación observable | Evento | Estado siguiente |
| --- | --- | --- | --- |
| Escritorio / listo | Panel Filtros visible; controles de categoría, marca y precio; selector de orden junto a resultados. | Cambiar campos | Se modifica sólo el borrador; URL y resultados no cambian. |
| Precio inválido | Alerta vinculada a los campos con `aria-invalid`; Aplicar deshabilitado. | Corregir el rango | Desaparece la alerta; Aplicar queda habilitado cuando el rango es válido. |
| Móvil / cerrado | Botón Filtros con contador de filtros aplicados. | Abrir | Diálogo modal visible; título recibe el foco y el fondo queda inerte. |
| Móvil / borrador | Controles del diálogo contienen los cambios sin aplicarlos. | Escape o Cerrar | Diálogo se cierra, el foco vuelve al botón; URL y resultados siguen aplicados. Al abrir de nuevo se reconstruye el último estado aplicado. |
| Móvil / aplicar | Criterios válidos en el diálogo. | Aplicar filtros | Se actualiza la URL, se reinicia la página, se cierra el diálogo y el foco va al encabezado de resultados. |
| Maestros cargando / error | Estado de carga; ante error, mensaje seguro y reintento; categoría/precio siguen separados de la disponibilidad de marca. | Respuesta o reintento | Maestros listos o error recuperable. Componentes cubren esta rama; su E2E con interceptación de navegador no pudo controlar la consulta SSR inicial (ver alcance abajo). |
| Productos cargando / vacío / error | Anuncio de carga, vacío exitoso o error recuperable, nunca vacío ante un fallo. | Respuesta o reintento | Resultados, estado vacío o error recuperable. La respuesta REAL del caso F008 terminó en un producto. |

## Separación de datos y evidencia REAL

### **SIMULADA; NO-G6**

Las pruebas locales utilizaron Frontend `d2a2ea7` y un clon temporal de Backend `develop` `29a705a8b1339dc321824ca4c417ebe4947d0e15`, configurado con `CATALOG_SOURCE=mock`, `BFF_MODE=mock` y `USE_MOCKS=true`. El E2E levantó ambos procesos en `localhost`; no consultó G6 ni alteró staging, servicios compartidos o Production.

Retest E2E delimitado a los criterios FE #32: **9/9 PASS**, Chromium, un worker. Incluyó rango invertido, aplicación combinada, orden, cancelar/teclado/foco móvil y limpiar filtros. Las respuestas de catálogo fueron fixtures MOCK.

### REAL — Preview vigente, consulta de catálogo informada por Giuliano

El responsable informó un recorrido manual de lectura en el Preview de `develop` [`https://g1-marketplace-frontend-b5cb5pzcq-andres-projects-3859b690.vercel.app/catalogo`](https://g1-marketplace-frontend-b5cb5pzcq-andres-projects-3859b690.vercel.app/catalogo), con los controles visibles:

- URL conserva `q=G6 QA Marketplace Desempate` y `sort=NAME_ASC`.
- Criterios aplicados visibles: Categoría Balones, marca Nike, precio S/40–S/50.
- La UI mostró un producto: `g6-qa-marketplace-ord-002`, S/49.90.
- Respuesta reportada: `page.number=0`, `size=4`, `totalElements=1`, `totalPages=1`, `X-Catalog-Source: REAL`.
- El resumen recibido no incluye `X-Request-Id` ni código HTTP; este informe no los infiere.

### REAL — observación manual parcial de rango invertido

Giuliano informó otra comprobación en el mismo Preview con `min=60` y `max=40`: se mostró la alerta `El precio mínimo no puede superar al máximo` y el botón **Aplicar filtros** quedó deshabilitado. En el panel Network sin filtro aparecía `session/current` con 200 y no se veía una solicitud `products`. La lista no estaba filtrada por `api/catalog/products`; queda pendiente confirmar ese panel con el filtro aplicado. Por eso este reporte no acredita todavía la ausencia REAL de una solicitud de productos. No hay status ni request ID de productos porque no se observó una respuesta de esa ruta.

La comprobación independiente de solo lectura en el mismo Preview, 2026-12-09 06:06–06:07 UTC, confirmó que Filtros, Categoría, Marca, Precio mínimo/máximo, Aplicar, Limpiar y Ordenar por se renderizaron. La solicitud inicial sin filtros a `/api/catalog/products` respondió 200, `X-Catalog-Source: REAL`, `X-Request-Id: 4b05233e-9d42-4078-b869-0dcfe1916bf0` y `totalElements=50`. Ese sondeo sólo verifica UI y listado sin filtros; el resultado filtrado anterior se atribuye al retest manual de Giuliano.

El caso REAL filtrado cubre precio S/40–S/50, categoría/marca y conservación de búsqueda/orden para el conjunto QA observado. No mide disponibilidad continua de G6 ni sustituye aceptación independiente; el caso REAL de rango invertido sigue pendiente de confirmar en Network filtrado.

## Validaciones ejecutadas

- `npm run test:components -- tests/catalog/criteria-h4.test.ts tests/components/catalog-controls-h4.test.tsx tests/components/clear-h4-issue31.test.tsx tests/routes/catalog-proxy.test.ts tests/routes/catalog-review.test.ts`: **58/58 PASS**.
- `npm run test:server`: **175 PASS, 1 SKIP**.
- `npm run typecheck`: **PASS**.
- `npm run lint`: **0 errores**; un warning existente de `react-hooks/exhaustive-deps` en `src/features/catalog/useCatalog.ts:48` (`result.key` y `result.state.status`).
- `npm run build`: **PASS** con Next.js 16.4.5. El primer intento en el sandbox no pudo iniciar el subproceso TypeScript (`EPERM`); el build local autorizado completó compile, tipos, páginas y trazas.
- Playwright de criterios: **9/9 PASS**. Para aislar el QA del backend compartido se usó una configuración temporal no versionada; su entorno, Backend SHA y clasificación MOCK se detallan arriba.

### Fallos del harness fuera del resultado de los criterios

En una ejecución exploratoria de 13 casos, cuatro no terminaron en PASS. Se mantienen separados de los criterios que sí pasaron:

1. El botón global `Reintentar` era ambiguo porque el servicio local MOCK devolvía 500 en `/api/cart/current` al usar la base cerrada de aislamiento. El test quedó acotado a la región Productos y pasó en la corrida 9/9.
2. El caso de caída de maestros esperaba interceptar con `page.route` una petición inicial realizada durante SSR por Next; el mock del navegador no controla esa llamada. La recuperación equivalente sí tiene cobertura de componentes/API, pero esa variante E2E no se acredita.
3. El test visual H4 busca `.category-card`, selector que no aparece en el home actual posterior al rediseño H5. No se cambió ese test heredado porque no es un criterio de FE #32.
4. El caso de error del home también intenta sustituir con `page.route` la consulta SSR inicial, por lo que el estado de error esperado no se establece. No se acredita ese E2E heredado.

La suite E2E delimitada a los nueve casos de aceptación sí pasó. Los cuatro casos anteriores no cambian el resultado de esos nueve y no se presentan como PASS.

## Cierre

No se reprodujo un fallo propio en los criterios aceptados y no se cambió el comportamiento de producción. El retest REAL informado no muestra una dependencia externa de G6 que bloquee ese escenario concreto. La issue queda abierta para revisión independiente y decisión del responsable; este PR no la cierra ni se fusiona.
