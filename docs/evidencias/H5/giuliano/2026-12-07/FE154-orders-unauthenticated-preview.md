# FE #154 · acceso anónimo a Mis pedidos

Corte local: 2026-12-07. Worktree: `/tmp/g1-fe154-anonymous-orders-20261207`, branch `fix/h5-154-orders-anonymous-auth`, base local `origin/develop` `187d0c152371c36744e2990b23d47154c64d517a`. Fix local: `608a65c`.

## Observación del Preview

La observación QA entregada para este cambio corresponde a la rama `qa/c001-staging`, commit `46ae7bcfc3e63b40e71e30d171027abf30c30f0f`. El listado Vercel de solo lectura devolvió dos deployments `READY` de ese mismo commit:

- [`g1-marketplace-frontend-nn9ixp1im-andres-projects-3859b690.vercel.app/mis-pedidos`](https://g1-marketplace-frontend-nn9ixp1im-andres-projects-3859b690.vercel.app/mis-pedidos), deployment `dpl_3qK7zdWzUkKfUbwH2EHyFvuLU8H5`.
- [`g1-marketplace-frontend-7a0kver4e-andres-projects-3859b690.vercel.app/mis-pedidos`](https://g1-marketplace-frontend-7a0kver4e-andres-projects-3859b690.vercel.app/mis-pedidos), deployment `dpl_9Egyb5uDEeEW2v1Kor2KjcVz6KrZ`.

La observación original no incluyó ID del deployment ni `X-Request-ID`; no se atribuye el request a uno de esos dos hosts ni se inventa un ID.

Según la observación reportada, una visita anónima a `/mis-pedidos` hizo `GET /api/orders/me` y recibió HTTP `401` con cuerpo `{"error":{"code":"UNAUTHENTICATED"}}`. La vista mostraba el título «Tu sesión venció» y solo «Reintentar». Como la visita era anónima, el copy de sesión vencida no describe el estado observado: no había una sesión previa que hubiese vencido.

## Retest del Preview con el cambio

El deployment Vercel `READY` [del commit `60cc876`](https://g1-marketplace-frontend-39rjrs189-andres-projects-3859b690.vercel.app/mis-pedidos) corresponde a esta rama y contiene el cambio de interfaz. En `/mis-pedidos`, `GET /api/orders/me?page=0&pageSize=10` respondió HTTP `401`. En escritorio y móvil, la vista mostró «Inicia sesión para consultar tus pedidos», el enlace «Iniciar sesión» a `/login?returnTo=%2Fmis-pedidos` y no mostró «Reintentar».

El registro de este retest conserva el status HTTP y el resultado visible; no conserva cuerpo de respuesta ni `X-Request-ID`. No se incluyó el link temporal de acceso al deployment en este informe.

## Retest de proveedores en la Preview #241 · 07/12/2026

Se usó exclusivamente la Preview de esta PR, deployment `READY` `dpl_FDkzRhumPn4eenACUY8EmckVrfb7`, SHA de aplicación `60cc8765047a42e10828c6fe6976dd7aa624abf4`. La variable de rama `MARKETPLACE_API_URL` está dirigida al servicio Render `g1-marketplace-backend-staging`; no se hicieron peticiones a Production. Todas las peticiones de esta sección fueron `GET` y no usaron una sesión ni escribieron datos. La fecha de revalidación es 07/12/2026 UTC; se incluyen hora e ID sólo cuando quedaron en la respuesta registrada.

| Vista / endpoint | Resultado observado en la Preview | Alcance de la observación |
| --- | --- | --- |
| V-005 · Inicio — `/api/catalog/home` | `2026-12-07 14:23:03Z`: `503 CATALOG_TIMEOUT`; `X-Request-Id: ddb7d8b4-9cbf-4daf-af07-cf069d32ffcb`; `traceparent: 00-c211ebd5d0f2489e92a4cb2c58490b62-6e0184d8063e4722-01`. Observación posterior independiente: `2026-12-07 14:41:30Z`, `200`, `X-Catalog-Source: REAL`, `X-Request-Id: 95f765dc-2c70-42c2-b1ee-f3303095d415`. | Una petición al API falló y otra posterior separada sí obtuvo respuesta real; no fue una acción de reintento en UI ni prueba de recuperación causal. El HTML inicial de `/` mostró el skeleton «Cargando destacados»; las consultas no ejecutaron JavaScript en navegador ni confirman el estado final tras el timeout. Render no devolvió logs coincidentes por ID/ruta en el intervalo del primer timeout. |
| V-006 · Catálogo — `/api/catalog/products`, `/api/catalog/filters` | Ambos `200`, `X-Catalog-Source: REAL`; request IDs `0a766912-083e-4ad9-b32b-f53e6197c0f6` y `3155d563-0156-4f3c-9db4-2677ce21ffde`. | Respuesta integrada real de productos y filtros. No se provocó un fallo real del proveedor ni se atribuye el caso de error local a este deployment. |
| V-007 · Ficha — `/api/catalog/products/{slug}` y `/variants` | Ambos `200`, `X-Catalog-Source: REAL`; IDs `328edd4a-2fe0-4d7e-aca8-e971c68ee1cc` y `bca14b43-294d-4b3f-89b2-e42090bc519a`. La ficha devolvió metadatos y variantes. | Comprueba una lectura positiva del catálogo real. Sigue pendiente el retest desplegado de degradación por región comercial (`503`/`504`). |
| V-001 a V-004 · Cuenta — `/api/v1/auth/capabilities` | `404 AUTH_UNAVAILABLE`. | La Preview no tiene `G1_AUTH_ENABLED` en su configuración branch-scoped; la guarda local devuelve este 404 antes de llamar a G7. No se comprobó el proveedor G7 ni los formularios con una sesión QA. |
| V-008 · Carrito — `/api/cart/current` | `200`, cuerpo con `status: OK` y `data`. | El endpoint respondió sin sesión, pero no expuso marcador de fuente. No se cuenta como integración real ni como retest de un carrito de cliente. |
| V-009 · Favoritos — `/api/wishlist` | `404 SANDBOX_DISABLED`. | No se llamó a la lista real de G7; la Preview no está habilitada para la sesión del flujo normal. |
| V-010 · Dirección — `/api/checkout/delivery-addresses` | `503 CHECKOUT_BACKEND_MODE_DISABLED`. | Esta Preview no tiene `CHECKOUT_MODE=bff` y `NEXT_PUBLIC_CHECKOUT_MODE=bff` branch-scoped; el request no llegó al BFF de Checkout. |
| V-015 · Pedidos — `/api/orders/me` | `401 UNAUTHENTICATED`; mensaje y enlace de login ya comprobados en escritorio y móvil, arriba. | El slice anónimo de esta PR queda cubierto; no se comprobó historial con sesión QA. |

El backend staging activo al hacer este retest es el deploy `dep-dcb38nojo6nc73d8of7g`, commit `dff3886a317341601f8e7a38088b9edf68891dd3`, estado `live`. El deploy `dep-dc9mvsjrjlhs73fikbag` (`43f25c0`), citado por la corrida V-010 del 4/12, ahora figura `deactivated`. Esa corrida sigue siendo evidencia histórica del deploy anterior, no una aceptación del staging actual.

No se pudo completar una captura visual posterior a la hidratación: Playwright quedó esperando y se canceló. La revisión automática inicialmente bloqueó `qa/c001-staging`; Giuliano luego autorizó expresamente ese deployment y se creó un enlace temporal. No se incluye el enlace ni su token en esta evidencia. Las consultas protegidas por Vercel `web_fetch` sí funcionaron. Sin embargo, el Playwright remoto volvió a quedar esperando y Chrome local no abrió una ventana: Chrome terminó con `zygote ... Broken pipe`; `xdg-open` falló con `Unable to allocate instance id` y luego `CanCreateUserNamespace() clone() failure: EPERM`. No se capturó el estado posterior a la hidratación ni se inició sesión en la aplicación.

## Cambio local

Para `UNAUTHENTICATED`, el historial ahora presenta «Inicia sesión para consultar tus pedidos» y la acción «Iniciar sesión» enlaza a `/login?returnTo=%2Fmis-pedidos`. El reintento queda disponible para otros errores, incluidos los recuperables como `ORDERS_UNAVAILABLE`.

La prueba focal modela el cuerpo anidado observado y verifica HTTP 401, copy neutral, destino de login, ausencia de `Reintentar` y una sola solicitud. El caso 503 mantiene el botón de reintento y verifica que una segunda solicitud exitosa recupere el historial.

## Verificación local

- Ejecución local registrada al preparar el cambio: `NODE_PATH=/tmp/g1-f144-native.Xzss7w/node_modules node_modules/.bin/vitest run tests/components/orders-history.test.tsx`, 1 archivo y 16 tests PASS.
- En la revalidación de este checkout, `node_modules/.bin/tsc --noEmit --incremental false`, `node_modules/.bin/eslint src/features/orders/OrdersHistory.tsx tests/components/orders-history.test.tsx` y `git diff --check` terminaron con exit 0.
- La reejecución de `node_modules/.bin/vitest run tests/components/orders-history.test.tsx` no llegó a descubrir tests: Vitest falló al iniciar porque este entorno no tiene un binding de Rolldown compatible. El workflow de GitHub Actions para el SHA `60cc876` sí completó `Build, Compile y Test` y `1. Lint, Typecheck y Unitarias` con `success`, junto con los checks `web`, `performance` y `e2e-cart-checkout` ([run 47768968840](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/actions/runs/47768968840)).


## Retest del Preview `develop` · 07/12/2026

Deployment Vercel `READY` `dpl_9nRJLiyQyCARHuToJsWkHTFjLwzZ`, branch `develop`, SHA `187d0c152371c36744e2990b23d47154c64d517a`, `target: null` (Preview). Se consultaron endpoints con `GET`, sin sesión de cliente ni escrituras.

| Vista / endpoint | Resultado observado (UTC) | Request ID |
| --- | --- | --- |
| V-005 · Inicio — `/api/catalog/home` | `15:10:03Z` · `503 CATALOG_UNAVAILABLE` | `320d38a6-89fd-41bf-856b-0089f97af7b4` |
| V-006 · Catálogo — `/api/catalog/products` | `15:10:06Z` · `503 CATALOG_UNAVAILABLE` | `780d58f0-d5fe-4240-84ee-313db5a571f5` |
| V-006 · Catálogo — `/api/catalog/filters` | `15:10:09Z` · `503 CATALOG_UNAVAILABLE` | `fdf8e6bb-8660-4ce4-9971-fa3a1e21972c` |
| V-008 · Carrito — `/api/cart/current` | `15:10:13Z` · `503 CART_BACKEND_UNAVAILABLE` | No devuelto |
| V-001 a V-004 · Cuenta — `/api/v1/auth/capabilities` | `15:10:17Z` · `404 AUTH_UNAVAILABLE` | No devuelto |
| V-009 · Favoritos — `/api/wishlist` | `15:10:24Z` · `404 SANDBOX_DISABLED` | No devuelto |
| V-010 · Dirección — `/api/checkout/delivery-addresses` | `15:10:28Z` · `503 CHECKOUT_BACKEND_MODE_DISABLED` | No devuelto |
| V-015 · Pedidos — `/api/orders/me?page=0&pageSize=10` | `15:21:34Z` · `503 ORDERS_UNAVAILABLE` | No devuelto |

El primer barrido de rutas encontró HTML `200` y no vacío para `/`, `/catalogo`, `/productos/adidas-adi-23-ht5027`, `/carrito`, `/favoritos`, `/checkout`, `/checkout/direccion`, `/checkout/confirmado/QA-RETEST-NOT-FOUND`, `/mis-pedidos`, `/login`, `/registro`, `/recuperar-contrasena` y `/restablecer-contrasena`. Es respuesta renderizada por servidor, previa a ejecutar JavaScript: Catálogo, ficha, carrito y pedidos aún mostraban “Cargando”; favoritos mostraba el CTA de inicio de sesión; la ruta de confirmación de prueba mostró “Fixture local”. Esto acredita que el servidor devuelve un shell HTML; no demuestra los estados finales tras un fallo de proveedor.

## Retest de V-010 en Preview `qa/c001-staging` · 07/12/2026

Deployment Vercel `READY` `dpl_9Egyb5uDEeEW2v1Kor2KjcVz6KrZ`, branch `qa/c001-staging`, SHA `46ae7bcfc3e63b40e71e30d171027abf30c30f0f`, `target: null` (Preview). `GET /api/v1/auth/capabilities` devolvió `200` con login, registro y recuperación habilitados. Sin una sesión de la aplicación, `GET /api/checkout/delivery-addresses` devolvió `401 UNAUTHENTICATED` a las `15:11:30Z`. El HTML de `/checkout/direccion` y `/checkout` devolvió `200` y mostró “Conectado al BFF”, “Comprobando sesión…”, “Cargando tus direcciones…” y “Consultando tu carrito actual…”.

Este corte demuestra que el BFF está habilitado, pero no acredita una cuenta QA, el estado vacío de direcciones ni un `503` recuperable con reintento. No se usó el correo QA, no se solicitó un código de inicio de sesión y no se creó ningún pedido. Para cerrar V-010 aún se necesita una sesión QA activa y revisar en navegador la respuesta real de direcciones, el estado vacío y la recuperación ante error.

La combinación de una query con el parámetro temporal de Vercel generó inicialmente URLs mal formadas y devolvió `400 INVALID_PARAMETERS`; ese resultado se descartó. El resultado válido de pedidos es el GET documentado arriba, con la query correctamente formada.

## Retest manual con sesión QA · 07/12/2026

Preview `qa/c001-staging`, SHA `46ae7bc`, con la configuración de Preview actualizada. Las observaciones siguientes corresponden al navegador del operador de QA y complementan el barrido anónimo anterior.

- V-010 · Dirección: DevTools sustituyó la respuesta por `{"data":[]}` y se mostró el formulario vacío. Con ese override aún activo, se bloqueó el GET y, al desactivar el bloqueo y reintentar, se observó un nuevo GET `200` y el formulario recuperado. La lista de esta sesión era simulada. El [retest del 4 de diciembre](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/blob/b9a3244b523532125b08e296b002268ed2e694d9/docs/evidencias/H5/V-010-direccion-envio/preview-2026-12-04/README.md) documenta una cuenta sin direcciones y respuestas reales.
- V-015 · Mis pedidos: con sesión QA, `GET /api/orders/me` devolvió `200` y `X-Orders-Source: REAL`.
- V-016 y V-017 · Detalle y seguimiento: se abrió un pedido existente en estado «Pagado» y se observó «El pedido aún no está en despacho» al consultar el seguimiento. Esta comprobación no cubre los estados posteriores al despacho.
- V-005 · Inicio: bloquear `GET /api/catalog/home` en DevTools mostró el error de catálogo y el botón «Reintentar». Al quitar el bloqueo y reintentar, las tarjetas se vieron durante la carga. Una vez completado el GET `200`, quedó un espacio en blanco debajo del banner. Ambas observaciones se hicieron en el mismo recorrido. El fallo inicial fue simulado en el navegador.

## Corrección de V-005 tras el retest manual

Las secciones de Inicio que se crean después de recibir datos podían quedarse transparentes. El efecto anterior sólo registraba las secciones montadas en su primera ejecución. La referencia ahora registra cada sección cuando aparece en el DOM y la animación empieza con el contenido ya visible.

La suite de componentes de Inicio pasó 4/4, además de TypeScript y ESLint focal. En Chrome local, Playwright bloqueó el GET de Inicio, mantuvo disponible el listado de productos y devolvió un `200` simulado al pulsar «Reintentar». Categorías, colecciones y destacados quedaron visibles en escritorio, móvil con movimiento reducido y escritorio sin `IntersectionObserver`. La prueba midió el estilo calculado de las secciones y comprobó que reintentar Inicio no vuelve a consultar la lista de productos. Estos resultados corresponden al código corregido con respuestas simuladas, no a una caída del proveedor.

## Límites

La prueba focal local usa un mock; no se presenta como una respuesta desplegada. El Preview `develop` sí mostró fallos de catálogo, carrito y pedidos; las rutas devolvieron shells HTML pero no se pudo observar su estado hidratado en navegador. Siguen pendientes V-001–V-004 con G7, los estados visuales finales de V-005–V-006, degradación regional de V-007, sesiones reales en V-008–V-009, cobertura de error de V-015–V-017 en el corte desplegado y V-011–V-014 con proveedor real. No se creó un pedido en estos retests. FE #154 permanece abierta hasta que esos gates y la revisión independiente estén acreditados.
