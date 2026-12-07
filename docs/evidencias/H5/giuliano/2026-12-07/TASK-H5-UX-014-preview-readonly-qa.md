# FE #154 · QA anónima de lectura del Preview

## Target e intento

- Preview `qa/c001-staging`: deployment Vercel `dpl_3qK7zdWzUkKfUbwH2EHyFvuLU8H5`, estado `READY`, commit FE `46ae7bcfc3e63b40e71e30d171027abf30c30f0f`.
- Host deployment: `g1-marketplace-frontend-nn9ixp1im-andres-projects-3859b690.vercel.app`; alias de rama: `g1-marketplace-frontend-git-qa-f233b3-andres-projects-3859b690.vercel.app`.
- Metadata contrastada con Vercel `get_deployment` en modo lectura. La fecha de creación del deployment corresponde a 2026-12-04 20:04:54 UTC.
- No abrí rutas en Playwright: al pedir un contexto aislado, la herramienta devolvió `Target.createBrowserContext: Not allowed`. No usé una pestaña compartida porque el navegador puede contener la sesión de otra persona.
- El lector web, al abrir `/checkout/direccion` en el alias anterior, respondió `URL ... is not accessible via this tool`; no proporcionó status HTTP, body ni DOM. Esto no permite clasificar la respuesta como 401, SSO, fallo de app ni fallo de proveedor.
- `vc`/`vercel` no está instalado en PATH. No se usó `vercel_web_fetch_vercel_url`, no se creó `_vercel_share`, no se abrió producción ni se intentó iniciar sesión.
- En esta corrida no hubo navegación efectiva al app, requests HTTP ni estados visibles; tampoco acciones de carrito, favoritos, pedidos, checkout o correo.

## Criterio y matriz contrastados

La Issue define: **ninguna vista queda en blanco si un proveedor no responde**. La matriz de 17 vistas de `docs/evidencias/H5/UX-013-014-estados/README.md` (commit consultado `8c5cd4c`) resume 28 pruebas locales y 52 capturas, mayormente con respuestas HTTP simuladas; pide verificar el corte desplegado y revisión visual independiente. La matriz no convierte fixtures en fallo real de proveedor.

| Grupo | Evidencia registrada existente | Lo que falta en este retest anónimo |
| --- | --- | --- |
| V-001–V-004, cuenta | Validaciones y escenarios de cuenta en tests/capturas locales. | No se inició sesión ni se provocó indisponibilidad de G7; carga/recuperación desplegada permanece sin comprobar. |
| V-005–V-006, Home/Catálogo | Estados locales y errores simulados; anteriores lecturas públicas de catálogo son evidencia de otros cortes. | No se pudo leer el Preview en contexto aislado; falta confirmar estados del deployment y una caída/timeout controlados en QA. |
| V-007, ficha | Casos locales 404/503/504. | No se abrió producto; falta retest de degradación de precio/región en proveedor desplegado. |
| V-008–V-009, carrito/favoritos | Respuestas simuladas en matriz y suites. | No se cargaron rutas ni sesión; no se puede verificar estado anónimo ni un error/recuperación real. No se mutaron esos recursos. |
| V-010, dirección | El comentario [#7447639148](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/issues/154#issuecomment-7447639148) y su README documentan el Preview de `qa/c001-staging` (FE `46ae7bc`) con una sesión/cuenta QA sin direcciones y Backend staging `43f25c0`. GET del BFF respondió `200 {"data":[]}` y la UI mostró aviso de vacío y formulario, sin tarjetas. En escritorio/móvil: requests `f1ff7c70-280a-4fd8-9603-5e8d599bead3` y `136a00a6-b70d-4bea-ad96-99f289f4cadf`. El `503 ADDRESS_SERVICE_UNAVAILABLE` se inyectó en navegador; cada reintento al BFF volvió con `200 {"data":[]}`: `08d3cd1c-9f57-466f-9a65-3222af9b8f3e` y `fd0f6ccb-89e9-4e72-a5ab-1dd8299bad05`. | Esa evidencia usa una sesión QA, así que no es un recorrido anónimo ni se repitió. No se intentó acceder a direcciones ni se usó correo/login. |
| V-011–V-014, checkout/confirmación | PR #180 y la matriz de checkout contienen estados locales con fixtures y proveedor simulado. | No se abrió carrito/checkout, no se creó ni consultó pedido y no se provocó una caída del proveedor de pagos. Falta gate integrado/desplegado y revisión aplicable. |
| V-015–V-017, pedidos/detalle/seguimiento | Capturas y casos de recuperación con respuestas HTTP simuladas. | No se usó sesión u orden existente; no se consultaron datos personales ni se probaron errores en runtime. |

## Clasificación

La comprobación remota nueva queda **bloqueada antes de HTTP** por la imposibilidad de crear contexto Playwright aislado y por la falta de acceso del lector web. No hay un status HTTP nuevo que atribuir a SSO, autenticación de aplicación o proveedor. La evidencia histórica arriba está separada por fecha, sesión y tipo de respuesta.

#154 sigue abierta. Para avanzar el retest en Preview hace falta un navegador aislado que permita el acceso anónimo a ese host; los casos que requieren sesión QA o provocar un error de proveedor deben coordinarse como gates separados. No se declara la matriz completa ni se modifica el estado remoto.

## Comprobaciones independientes del supervisor

Corte del 07/12/2026, 03:12–03:14 UTC, en el mismo deployment READY. Navegación anónima desde el navegador compartido que ya estaba en Preview; no se inició sesión ni se usó correo. Todas las solicitudes generadas en este corte fueron GET. No se enviaron formularios de checkout, no se creó pedido ni se modificaron carrito/favoritos.

| Vista | Respuesta observada | UI observada | Límite |
| --- | --- | --- | --- |
| V-007 · detalle de adidas Messi Club | Producto 200/REAL/no-store, request `73534c03-1c74-44dc-92c9-678e269a2a8c`. Precio 503 `PRICING_UNAVAILABLE`, request `2ad25915-b6df-4483-8271-146cbb63346c`; disponibilidad 503 `INVENTORY_UNAVAILABLE`, request `2ae328dd-f039-4e0f-bf00-3d389bc56e2b`. Al usar los controles de reintento, ambos GET volvieron a 503/REAL/no-store: precio `66bf5f74-08ab-48d0-aff3-72755419b9d3`; disponibilidad `e7aeefdf-9832-4df2-9cc6-661fa13e8f74`. | Producto y descripción visibles; `Precio por confirmar`, `Disponibilidad por confirmar`, controles `Reintentar` y `Volver a consultar`. | Confirma la degradación desplegada en FE→BFF; no es una traza APIM ni prueba de recuperación exitosa.
| V-008 · carrito | `GET /api/cart/current` HTTP 200. | Estado vacío con enlace para explorar catálogo. | Solo el estado normal vacío, no error del proveedor.
| V-009 · favoritos | `GET /api/v1/auth/session` HTTP 200, `authenticated=false`. | Pantalla de acceso con explicación y enlace para iniciar sesión. | No se consultó una lista privada ni se probaron 503/recuperación.
| V-010 · dirección | `GET /api/checkout/delivery-addresses` HTTP 401, `UNAUTHENTICATED`. | Mensaje `Tu sesión venció. Inicia sesión para continuar con tu compra.` y enlace de login; el resumen también informa carrito vacío. | Esta respuesta es de autenticación anónima, no de fallo de proveedor; no se accedió a direcciones.
| V-015 · historial | `GET /api/orders/me?page=0&pageSize=10` HTTP 401, `UNAUTHENTICATED`, `X-Orders-Source: UNCONFIGURED`. | Mensaje de sesión vencida con botón `Reintentar`, sin vista en blanco. | No se consultó historial con sesión ni se probó indisponibilidad recuperable.

Home, listado y favoritos anónimos también quedaron observados en el retest relacionado F-006/F-007/F-008. V-001–V-004, V-011–V-014, V-016 y V-017 siguen sin retest anónimo nuevo; las fallas simuladas históricas se mantienen separadas del corte REAL. #154 no se cierra: faltan varias filas de la matriz, recorridos con la sesión QA y los casos de proveedor que aún no se han verificado en runtime.
