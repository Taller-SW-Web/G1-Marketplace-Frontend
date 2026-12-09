# FE #30 — búsqueda: retest Preview del 08/12/2026

**Issue:** [Marketplace Frontend #30](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/issues/30)
**Deployment:** Preview `qa/c001-staging`, `dpl_EiuXVkmoeFmmMw2sqRfPWAM6dquN` (`READY`)
**URL:** https://g1-marketplace-frontend-6ydyoq48b-andres-projects-3859b690.vercel.app/catalogo
**Source FE:** `7c0738785031c0a5e998a24105c645c953bcb955`
**Backend staging:** Render `g1-marketplace-backend-staging`, deploy `b6c933e`
**Ventana coordinada:** 18:53–19:00 UTC / 13:53–14:00 Lima. El reset del buscador vacío con Enter se observó a las 19:00:29 UTC, 29 segundos después de esa ventana. Se hizo una revalidación adicional del botón a las 19:28:54 UTC.

La navegación fue directa al host Preview desde el navegador Playwright existente. No se inició sesión, no apareció SSO, y no se usó OIDC ni un enlace temporal compartido. Las solicitudes de catálogo fueron de lectura.

## UI en Preview

| Caso | Resultado UI y HTTP | Request ID FE/BFF |
| --- | --- | --- |
| Consulta `G6 QA Marketplace Desempate` | URL conserva `q`; muestra 2 productos homónimos; GET 200, `X-Catalog-Source: REAL`, `no-store`, `totalElements=2`. | `a644fd1a-99d6-4449-af69-62ab2ba3363d` |
| Control sin coincidencias `giuliano-control-no-match-20261208` | URL conserva `q`; muestra 0 productos, el mensaje **No encontramos productos con estos criterios** y el criterio aplicado. GET 200/REAL/no-store, `data=[]`, `totalElements=0`. | `a01c3423-c196-4ec1-a0d4-253962eccf7d` |
| Longitud 1 (`a`) | El formulario muestra el error de longitud; la URL no cambia y no se observó GET de productos con la consulta. | No hubo solicitud ni ID. |
| Longitud 121 (`x` repetida) | El formulario muestra el error de longitud; la URL no cambia y no se observó GET de productos con la consulta. | No hubo solicitud ni ID. |
| Consulta vacía enviada con Enter | Tras vaciar el campo, Enter devuelve a `/catalogo`; muestra 50 productos. GET 200/REAL, `totalElements=50`. | `2916183f-438b-4050-9876-2c8e3058e3f2` |

La respuesta de búsqueda positiva incluyó `traceparent=00-0de2a0e757b94425a53282dae72ffc3a-a41aa639adcf477b-01`; la respuesta vacía incluyó `traceparent=00-c75f9640d0464ae2b3fef4757404e9fc-56fc2cd5c441472a-01`. Son valores visibles en las respuestas FE; no acreditan propagación ni trazabilidad upstream de APIM/G6.

## Retest manual de transporte y recuperación · 08/12/2026, 19:16–19:17 Lima

Giuliano ejecutó esta prueba en el Preview vigente de `develop`, commit `408a93b310736171c69be9b7cbb3daeb5812b9b3`, URL `https://g1-marketplace-frontend-4i6vt7tw6-andres-projects-3859b690.vercel.app/catalogo`. La PR #242 está basada en ese `develop`; su HEAD `30a2de5` contiene documentación y no tenía un deployment Preview propio al consultar Vercel.

1. Con la búsqueda `adidas`, Chrome DevTools bloqueó `GET /api/catalog/products?q=adidas` con estado `(blocked:devtools)` y 0 B. La UI mostró «El catálogo no está disponible» y conservó el texto de búsqueda.
2. Después de desactivar la regla y pulsar «Reintentar», la misma consulta terminó en HTTP `200`; la página conservó `adidas` y mostró 18 productos.
3. La respuesta exitosa mostró `X-Catalog-Source: REAL` y `X-Request-Id: 7e03437b-e059-4a48-a614-8fcf9d991959`.

Capturas aportadas por Giuliano:

- [Error de catálogo y solicitud bloqueada](./fe30-search-retry-chrome/01-search-blocked.png)
- [Recuperación HTTP 200 y 18 productos](./fe30-search-retry-chrome/02-retry-200.png)
- [Headers de la respuesta REAL](./fe30-search-retry-chrome/03-response-headers.png)

## Timeout simulado en la UI y reintento REAL · 08/12/2026, 21:56–21:58 Lima

En el mismo Preview de `develop` (`408a93b`), Giuliano armó en DevTools Console un `window.fetch` shim de una sola coincidencia para `GET /api/catalog/products?q=adidas`. El shim devolvió al cliente un objeto `Response` HTTP `504` con `code=CATALOG_TIMEOUT`; el ID sintético registrado por Console fue `672a075d-47f4-4241-a71a-9e9b9c2a381c`. La UI mostró «El catálogo tardó demasiado en responder. Inténtalo nuevamente.» y conservó la consulta `adidas`.

Al pulsar **Reintentar**, el shim dejó pasar la llamada real de la aplicación. La UI volvió a mostrar 18 productos. DevTools mostró la solicitud `products?q=adidas` con HTTP `200`; Giuliano confirmó `X-Catalog-Source: REAL` y compartió `X-Request-Id: a47a0bda-2b36-4fe7-87b1-637856d7648c`.

Capturas:

- [UI con timeout y consulta conservada](./fe30-search-retry-chrome/04-timeout-simulado-ui.png)
- [Reintento 200 y 18 productos](./fe30-search-retry-chrome/05-retry-real-200.png)

**Alcance:** el 504 fue simulado dentro de la pestaña; no fue una respuesta enviada por el BFF de Vercel ni aparece como transacción de red en Network. Este caso verifica que la UI interpreta `CATALOG_TIMEOUT` y conserva `q`; el reintento posterior sí llegó a la API real y su respuesta se etiquetó `REAL`. La respuesta de 504 de backend está cubierta aparte por la simulación desplegada del `CatalogModule` en [BE #49 PR #560](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/pull/560), contra un fixture loopback y marcada `SIMULADA; NO-G6`.

Se consultaron en modo lectura los logs de Render staging para `a47a0bda-2b36-4fe7-87b1-637856d7648c` en la ventana 02:57:30–03:00:00Z; esa consulta no encontró el ID. Por eso no se afirma correlación de esta nueva llamada con Render/G6. La correlación de la repetición anterior, request `7e03437b-e059-4a48-a614-8fcf9d991959`, permanece documentada arriba.

Esta prueba confirma el manejo de un fallo de transporte simulado en el navegador y la recuperación de la UI. No representa un `503`/timeout HTTP del BFF ni una falla de G6/APIM, y no acredita trazabilidad upstream.

## Staging BFF en la ventana coordinada

El agente de Backend #49 consultó el servicio Render staging en la misma ventana. Sus IDs son distintos de los recibidos por FE y no se obtuvo correlación de proveedor/G6 por petición; por ello se informan como evidencia paralela, no como correlación 1:1:

| Caso API | Resultado staging | Request ID BFF |
| --- | --- | --- |
| Búsqueda positiva de los dos productos | GET 200/REAL; 2 resultados, orden `NAME_ASC`. | `79de744f-58d4-4cd1-ab7e-31db6df33ed3` |
| Consulta sintética sin coincidencias | GET 200/REAL; 0 resultados, `data=[]`. | `e0632e7c-cf9f-440e-93c8-3fe970203808` |
| Longitud 1 (`a`) | GET 400, `INVALID_SEARCH_QUERY`, rechazado antes del proveedor. | `3676d628-22e1-46c3-90f5-12167b2babc1` |
| Longitud 2 (`xx`) | GET 200/REAL; límite inferior inclusivo aceptado. | `81e01d70-c17f-485c-a61a-5334829f7902` |
| Longitud 120 (`x` repetida) | GET 200/REAL; límite superior inclusivo aceptado. | `658c3b6c-a2c0-4cbf-a5b8-8964ceba5943` |
| Longitud 121 (`x` repetida) | GET 400, `INVALID_SEARCH_QUERY`, rechazado antes del proveedor. | `59fdd6ee-54a1-47af-aa2b-3802231003fc` |

Los logs de Render confirman estos IDs/status y muestran `queryHash`; no exponen un ID de proveedor ni una traza G6 para las consultas de productos.

## Limpieza desde el estado vacío

En el estado vacío el botón accesible **Limpiar búsqueda** y el enlace **Ver catálogo completo** aparecieron en la UI. El primer viewport medía 1584×697 CSS px y el botón quedaba debajo del borde (`y=709`). Se amplió el viewport a 1584×1000; se confirmó que el botón estaba visible y habilitado y que su centro apuntaba al texto del botón. Aun así, `scrollIntoViewIfNeeded()` y los intentos `click({trial:true})` de Playwright expiraron esperando estabilidad (30 s y 5 s); el enlace también expiró al intentar click. No forcé una interacción. Ese primer intento solo confirmó el control presente; la revalidación independiente que sigue sí verifica el click desde resultados vacíos. El reset anterior acredita además la ruta de consulta vacía con Enter.

**Revalidación independiente del root:** en otra pestaña del mismo Preview, se abrió `/catalogo?q=giuliano-control-no-match-20261208`, se esperó la región **No encontramos productos con estos criterios** y se pulsó **Limpiar búsqueda** con un click normal. La UI volvió a `/catalogo` y mostró 50 productos. El GET posterior fue 200/REAL, `totalElements=50`, request ID `1d5b80aa-e5b1-47ab-87c6-e007ae2c5d46`, a las 19:28:54 UTC (1883 ms). Con este corte queda verificado el botón desde el estado vacío.

## Regresiones focales simuladas

En el commit `78ec3d3` se corrigieron aserciones/selectores obsoletos de dos pruebas existentes, sin duplicar casos. Luego se cubrieron por separado el timeout de transporte del navegador y la respuesta HTTP 504 `CATALOG_TIMEOUT` del BFF simulado. Los dos casos son locales y simulados; no llaman a G6 ni acreditan fallos en Render.

```text
CI=1 NEXT_TELEMETRY_DISABLED=1 npx playwright test --config playwright.config.ts tests/catalog.spec.ts -g 'SIMULADA: browser timeout preserves q and retries successfully|MOCK: HTTP 504 CATALOG_TIMEOUT preserves q and retries|MOCK: slow old response cannot overwrite new query|MOCK: recoverable provider 503 preserves q and retries|query 1/121 characters never requests products'
5 passed (12.2s), run from `981d57e`
```

- La carrera demora 650 ms la respuesta anterior de `running` y comprueba que no reemplace los resultados de `polo`.
- El 503 y la respuesta HTTP 504 se simulan con `page.route`; son casos **MOCK**, no fallos reales de G6.
- El caso **SIMULADA** aborta la primera petición del navegador con `timedout`; el segundo intento llega únicamente al BFF local configurado como mock. No simula ni acredita timeout de G6/APIM, timeout de BFF o propagación upstream.
- El caso 1/121 comprueba que no se haga la llamada de productos.

Validación local: Playwright inicia FE en `127.0.0.1:3100` y Backend local `28ab802` con `BFF_MODE=mock`, `CATALOG_SOURCE=mock`, `USE_MOCKS=true`. `npm run build`, `npm run typecheck`, `npx eslint tests/catalog.spec.ts`, `git diff --check` y los cinco casos focales pasan. El runner registra errores Prisma de la llamada automática `/api/cart/current` porque la fixture apunta a `127.0.0.1:1`; es ajeno a las solicitudes de catálogo y los asserts focales pasan. El build pasó al permitir la ejecución local de procesos; la primera ejecución en sandbox restringido no pudo iniciar `tsc --showConfig` (`spawnSync /usr/bin/node-22 EPERM`). No se llamó a G6 ni a un proveedor real.

## Estado de error y timeout para #30

Con la aclaración de Jim, se aceptan fallos simulados siempre que la prueba ejercite nuestros despliegues y se identifique como simulación. Por ello, #30 no depende de que G6/OPS u otro grupo modifique su servicio ni de obtener una traza upstream; esos gates de integración se siguen en Backend #49, no en esta QA funcional.

El error de transporte y la recuperación ya se probaron en el Preview desplegado de `develop` (`408a93b`): DevTools bloqueó la búsqueda, la UI conservó `q` y mostró el estado de error; al retirar el bloqueo, el reintento devolvió `200 REAL` con 18 productos. El request `7e03437b-e059-4a48-a614-8fcf9d991959` quedó correlacionado con el log de Render staging.

La UI también recibió `504 CATALOG_TIMEOUT` desde un `Response` sintético de una sola vez inyectado en el `fetch` del navegador. La captura verifica el mensaje específico y que `q` persiste; al reintentar, el shim dejó pasar la llamada REAL, que devolvió 200/18 productos. Request ID sintético del primer estado: `672a075d-47f4-4241-a71a-9e9b9c2a381c`; request ID del retry: `a47a0bda-2b36-4fe7-87b1-637856d7648c`. No se obtuvo un log coincidente para este retry, y no se afirma una respuesta HTTP 504 del BFF de Preview ni un fallo real de G6.

Con las comprobaciones focales ya documentadas y esta evidencia publicada, los criterios de FE #30 quedan disponibles para revisión independiente. La PR conjunta #242 continúa Draft por sus otras issues agrupadas; esta evidencia no cierra #30 ni cambia por sí sola el estado de esa PR.
