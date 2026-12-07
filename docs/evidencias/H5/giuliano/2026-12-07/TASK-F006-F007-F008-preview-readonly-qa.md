# QA de lectura en Preview — FE #28, #30 y #32

## Corte observado

- Fecha de navegador: 2026-12-07 02:48:40–02:52:31 UTC (2026-12-06 21:48–21:52, Lima).
- Target indicado para este retest: Preview `qa/c001-staging`, host `g1-marketplace-frontend-nn9ixp1im-andres-projects-3859b690.vercel.app`, commit FE `46ae7bcfc3e63b40e71e30d171027abf30c30f0f`, deployment `dpl_3qK7zdWzUkKfUbwH2EHyFvuLU8H5`.
- Navegación hecha directamente con Playwright al host Preview. No se usó el fetcher protegido de Vercel ni se creó un `_vercel_share`; no se abrió producción.
- La portada y las consultas probadas cargaron sin pantalla SSO. El registro de red al terminar contiene 150 solicitudes, todas `GET` y HTTP 200; no hubo 401/403 en ese corte. No se inició sesión ni se usó el buzón QA.
- Se observó un `GET /api/cart/current` automático al cargar la app; no se hicieron escrituras de carrito, favoritos o pedido ni se iniciaron compras. No hubo solicitudes `POST`, `PUT`, `PATCH` o `DELETE` en la captura.
- No se guardaron cookies, tokens, correo, capturas con datos personales ni query strings con valores. Los request IDs anotados pertenecen a respuestas FE/BFF; no identifican una traza upstream de APIM.

## Evidencia por Issue

### FE #28 — Inicio y categorías

- `GET /api/catalog/home`: HTTP 200, `X-Catalog-Source: REAL`, `Cache-Control: no-store`; request ID `44cff6ef-f112-47d6-afeb-ee7b934b7d9a`. El cuerpo observado contiene 11 categorías y 1 producto destacado. La Home mostró sus secciones de categorías y productos.
- El listado general cargó con HTTP 200/REAL/no-store; request ID `b7291f1a-d89d-4c52-b3cf-1b3783feb15f`, `totalElements=50` en página 0.
- Desde la Home se pulsó la categoría **Balones**. La ruta resultante fue `/catalogo` con `categoryIds` (valor omitido); la UI indicó 13 productos. `GET /api/catalog/products` con filtro de categoría respondió HTTP 200/REAL/no-store; request ID `8709eab8-b0f7-4f6b-b031-625528230ee7`.
- Este corte cubre la lectura de Home/categorías y la navegación a una URL de categoría. No se probó favorito anónimo/O-003 ni el resto de estados y transiciones de #28; la evidencia no cierra la Issue.

### FE #30 — Búsqueda

- **Positiva:** se envió desde el buscador móvil una consulta de fixture conocida con dos homónimos. La UI mostró `1–2 de 2 productos`. `GET /api/catalog/products` respondió HTTP 200/REAL/no-store, dos elementos y `totalElements=2`; request ID `7dc699a3-9c2c-46f7-9f45-9764b4c84564`. El valor de `q` se omite.
- **Sin coincidencias:** se envió una consulta sintética de control. La URL conservó `q` (valor omitido), la UI mostró **No encontramos productos con estos criterios** y el criterio aplicado quedó visible. `GET /api/catalog/products` respondió HTTP 200/REAL/no-store con `data=[]`, `totalElements=0`; request ID `d37a1d8c-4891-491d-a0b5-4b9e29a005a7`.
- **Limpiar:** se pulsó el control para quitar la búsqueda. La URL volvió a `/catalogo` y el listado por defecto cargó HTTP 200/REAL/no-store, 24 elementos en la página y `totalElements=50`; request ID `a457cb0e-462b-4a6b-9819-44a669c6071b`.
- **Validación corta:** al enviar una entrada de longitud 1, el buscador quedó marcado inválido y mostró `Escribe entre 2 y 120 caracteres.` La ruta no cambió por esa entrada y no apareció una llamada de catálogo que la enviara. No hay request ID para la validación.
- No se probaron en este corte respuesta lenta anterior, longitud 121, ni 503/timeout controlados y recuperación. Tampoco se atribuye causa upstream. #30 sigue incompleta.

### FE #32 — Filtros móviles

- Viewport Playwright: 390 × 844 CSS px. Con la categoría Balones activa, se abrió **Filtros (1)**. El diálogo mostró selector de marca, campos de precio y acciones **Limpiar**/**Aplicar filtros**.
- Se pulsó Escape. El diálogo desapareció, la URL mantuvo el criterio de categoría y el foco volvió al botón Filtros. No se pulsaron Aplicar/Limpiar ni se cambiaron filtros; por tanto este corte no cubre rango invertido, persistencia de búsqueda/orden, combinación de filtros ni la respuesta filtrada.
- No se hicieron negativos/timeouts de G6. #32 sigue incompleta.

## Clasificación del resultado

Las lecturas realizadas demuestran respuestas 200/REAL a través del Preview FE→BFF para los casos indicados; no son traza de APIM ni un retest de 503/timeout. El registro de consola mostró violaciones CSP de la integración de feedback `vercel.live` (estilos inline y `frame-src`), no un 401 del login ni un error HTTP de las rutas de catálogo observadas. Este documento no declara aceptación ni cambia el estado de las Issues.

## Revalidación independiente del supervisor

Corte adicional del 07/12/2026, 02:57–02:58 UTC, contra el mismo host Preview:

- La Home cargó directamente sin pantalla SSO. `GET /api/catalog/home` devolvió HTTP 200, `X-Catalog-Source: REAL`, `Cache-Control: no-store`, 11 categorías y un producto destacado. Request ID: `61993c56-585c-49f7-9a34-00a4a102e2fb`.
- La ruta de categoría Balones cargó con `categoryIds` en la URL; la UI mostró 13 productos. Su GET de productos devolvió HTTP 200/REAL/no-store. Request ID: `70a70a04-3a2f-44bb-bbd5-bd02c6e9bc96`.
- Una consulta de búsqueda sintética con dos productos homónimos mostró `Mostrando 1–2 de 2 productos`. El GET devolvió HTTP 200/REAL/no-store y `totalElements=2`. Request ID: `f15ce1f9-32be-4649-a712-9265ed85293d`.
- En este corte del supervisor las solicitudes iniciadas fueron GET; no se inició sesión ni se realizaron acciones de carrito, favoritos o pedido.
- La consola volvió a mostrar siete errores CSP de la integración de feedback `vercel.live`; no impidieron las respuestas de Home, categoría o búsqueda observadas.

Esta comprobación independiente confirma solo esos tres caminos positivos; no cubre escenarios faltantes, APIM ni timeout.

## Interacciones adicionales del supervisor en Preview

Corte del 07/12/2026, 03:01–03:04 UTC, viewport 390 × 844 CSS px:

- **#32, rango invertido:** con el buscador y orden existentes, se escribió un mínimo mayor que el máximo dentro del diálogo. La UI mostró `El precio mínimo no puede superar al máximo.` y deshabilitó **Aplicar filtros**. La URL no cambió y el historial filtrado de red no mostró un GET de productos nuevo para ese rango.
- **#32, aplicar filtro conservando contexto:** se seleccionó la marca Nike y se aplicó. La URL retuvo `q` y `sort=NAME_ASC`, añadió `brandIds` y la consulta respondió HTTP 200/REAL/no-store, `totalElements=2`. Request ID: `18f888dc-b936-4629-8aee-faa3fba56a48`.
- **#32, cancelar y Escape:** al cerrar el borrador inválido, la URL no cambió; el diálogo cerró y el foco volvió al botón Filtros. Tras aplicar la marca, Escape volvió a cerrar el diálogo conservando URL/filtro y restaurando el foco al disparador.
- **#30, longitud máxima:** se envió una entrada sintética de 121 caracteres. La UI mostró `Escribe entre 2 y 120 caracteres.`; la URL no cambió y no se observó GET de catálogo con ese valor. No se registró request ID para la validación.

### FE #28 — favorito anónimo/O-003

- Con sesión `anonymous` confirmada por `GET /api/v1/auth/session` (HTTP 200, `authenticated=false`), se pulsó **Guardar en favoritos** en Preview. Apareció el diálogo **Se requiere una sesión** y el texto explica que el acceso real no está integrado. La interfaz no muestra literalmente el identificador `O-003`, así que se registra como diálogo de sesión requerida, sin afirmar la correspondencia de diseño.
- Se cerró con **Ahora no**. La URL siguió igual, el foco volvió al botón y no se observó ningún `POST /api/wishlist/items`; no se guardó ni quitó un favorito.

Siguen pendientes para #28 los demás estados/transiciones visuales y la aceptación explícita de O-003 por el revisor. Para #30 faltan respuesta lenta anterior, 503/timeout controlado y recuperación; para #32 faltan negativos/timeouts de G6 y los demás estados de su matriz. Estos ensayos no constituyen APIM trace ni cierre/aceptación de las Issues. No se iniciaron sesión ni pedido, y no se usó el buzón QA.

## Retest adicional de filtros en Preview

Corte del 07/12/2026, 03:23–03:25 UTC, viewport 390 × 844 CSS px, mismo deployment Preview `qa/c001-staging` y commit `46ae7bcfc3e63b40e71e30d171027abf30c30f0f`:

- **Combinación con resultado:** se aplicaron categoría Balones, marca Nike y rango S/ 100–500. La URL conservó los tres criterios; la UI mostró un producto, Nike Academy. `GET /api/catalog/products?categoryIds=…&brandIds=…&minPrice=100&maxPrice=500` devolvió HTTP 200/REAL/no-store, `totalElements=1`; request ID `f66d65a0-11b7-4219-aa9f-d401203f0553`.
- **Limpiar y restablecer:** **Limpiar filtros** quitó todos los criterios, restauró `/catalogo` y mostró 50 productos. El GET sin parámetros devolvió HTTP 200/REAL/no-store; request ID `1d49a79e-040d-4540-bcbd-a4937b009efb`.
- **Combinación vacía:** Balones + Nike + rango válido S/ 5000–10000 devolvió cero elementos. La UI mostró **No encontramos productos con estos criterios** y el enlace **Ver catálogo completo**. El GET filtrado fue HTTP 200/REAL/no-store, request ID `0a4ccdc8-c45e-4b76-9ac5-980c0b02fe7d`.

Esto acredita combinación/rango válido, estado sin coincidencias y reset en el Preview. No se inyectó un fallo ni se provocó timeout; el criterio de negativos/recuperación de G6 continúa pendiente. No hubo solicitudes de escritura.

## Correlación Render para búsqueda · FE #30 / BE #49

El Backend staging registró los mismos request IDs que el Preview: la búsqueda positiva `f15ce1f9-32be-4649-a712-9265ed85293d` y la búsqueda vacía `d37a1d8c-4891-491d-a0b5-4b9e29a005a7` llegaron a `GET /api/v1/catalog/products`. Ambos logs indican `source=REAL`, HTTP 200 y seudónimo `queryHash`; duraciones de 771 ms y 784 ms. El valor de `q` queda omitido.

La correlación confirma los caminos positivos y sin coincidencias de FE→BFF staging para #30/#49. No entrega una traza APIM/G6 ni cubre límites, error, timeout o recuperación; esos gates siguen pendientes.

## Correlación Render para filtros · FE #32 / BE #53

Render registró los mismos IDs de Preview para la combinación Balones+Nike+S/100–500 (`f66d65a0-11b7-4219-aa9f-d401203f0553`), el rango sin coincidencias (`0a4ccdc8-c45e-4b76-9ac5-980c0b02fe7d`) y la limpieza a catálogo completo (`1d49a79e-040d-4540-bcbd-a4937b009efb`). Cada registro corresponde a `GET /api/v1/catalog/products`, `source=REAL`, HTTP 200; duraciones de 3056 ms, 4066 ms y 1414 ms.

Esto confirma las rutas positivas y vacía FE→BFF staging para #32/#53. No aporta una traza APIM/G6 ni prueba de error/timeout; la validación de marcas/precio pendiente de G6 y esos gates siguen abiertos.
