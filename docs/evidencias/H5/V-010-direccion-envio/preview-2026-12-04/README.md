# V-010 · Retest del Preview BFF · 4/12/2026

Preview de `qa/c001-staging`: [abrir Dirección](https://g1-marketplace-frontend-git-qa-f233b3-andres-projects-3859b690.vercel.app/checkout/direccion). El navegador mantuvo la sesión QA. El backend de staging estaba en el deploy activo [`43f25c0`](https://dashboard.render.com/web/srv-dc92ocgjo6nc73ba61q0/deploys/dep-dc9mvsjrjlhs73fikbag). Render registró las dos consultas de reintento en la instancia `srv-dc92ocgjo6nc73ba61q0-dmnsm` después de que ese deploy quedó activo.

## Resultado

| Caso | Escritorio | Móvil | Origen de la respuesta |
| --- | --- | --- | --- |
| Sin direcciones | La interfaz mostró el aviso y el formulario para registrar la primera dirección, sin tarjetas | La interfaz mostró el aviso y el formulario para registrar la primera dirección, sin tarjetas | `200 {"data":[]}` simulado en el navegador; la cuenta QA real conserva una dirección |
| Recuperación | Se mostró el error, se pulsó «Reintentar carga de direcciones» y luego se mostró la lista | Se mostró el error, se pulsó «Reintentar carga de direcciones» y luego se mostró la lista | `503 ADDRESS_SERVICE_UNAVAILABLE` simulado en el navegador; el reintento llegó al BFF y staging respondió `200` |

Los `requestId` y estados siguientes se contrastaron con los logs de Render; no se exportaron logs que incluyan otros eventos:

- Escritorio: `200`, `requestId` `247b6108-9170-481d-9ef9-cbdbb006427c`, 4/12/2026 21:06:56 Lima.
- Móvil: `200`, `requestId` `b2e8c859-eea8-4679-b02d-12d972a227e4`, 4/12/2026 21:06:58 Lima.

Las capturas completas `04`–`08` ocultan el encabezado de cuenta. `05` y `07` también cubren la dirección guardada. Las seis primeras son recortes de los estados correspondientes y cubren los datos de dirección que aparecen.

## Capturas

- `01-vacio-desktop.png` y `01-vacio-mobile.png`
- `02-error-desktop.png` y `02-error-mobile.png`
- `03-recuperado-desktop.png` y `03-recuperado-mobile.png`
- `04-error-full.png` y `05-recuperado-full.png` (escritorio)
- `06-error-mobile-full.png` y `07-recuperado-mobile-full.png` (móvil)
- `08-vacio-desktop-full.png` y `08-vacio-mobile-full.png`

El recorrido anterior usó la cuenta QA que tenía una dirección. Se completó la comprobación del vacío real con una cuenta nueva en el retest siguiente.

## Vacío real y reintento con la cuenta nueva

Chrome en el [Preview de Dirección](https://g1-marketplace-frontend-git-qa-f233b3-andres-projects-3859b690.vercel.app/checkout/direccion), rama `qa/c001-staging` en `46ae7bc` según GitHub. Deploy de backend `43f25c0` [activo en Render](https://dashboard.render.com/web/srv-dc92ocgjo6nc73ba61q0/deploys/dep-dc9mvsjrjlhs73fikbag). El navegador emitió `GET /api/checkout/delivery-addresses` al abrir la pantalla. El BFF de staging registró los GET que aparecen abajo y el Preview devolvió `200 {"data":[]}`. Dirección mostró «Aún no tienes direcciones guardadas» y el formulario «Nueva dirección», con cero tarjetas de dirección.

| Caso | Tamaño | Hora Lima, 4/12/2026 | Resultado y requestId de Render | Evidencia |
| --- | --- | --- | --- | --- |
| Vacío desde la carga inicial | Escritorio, 1280 × 900 | 22:01:05 | `200 {"data":[]}` · `f1ff7c70-280a-4fd8-9603-5e8d599bead3` | [Captura](vacio-real/v010-vacio-real-escritorio.png) |
| Vacío desde la carga inicial | Móvil, 390 × 844 | 22:01:07 | `200 {"data":[]}` · `136a00a6-b70d-4bea-ad96-99f289f4cadf` | [Captura](vacio-real/v010-vacio-real-movil.png) |
| Recuperación de la consulta | Escritorio, 1280 × 900 | 22:06:08 | `503` simulado → Enter en «Reintentar carga de direcciones» → `200 {"data":[]}` real · `08d3cd1c-9f57-466f-9a65-3222af9b8f3e` | [Error](vacio-real/v010-503-controlado-escritorio.png) · [Formulario recuperado](vacio-real/v010-vacio-tras-reintento-escritorio.png) |
| Recuperación de la consulta | Móvil, 390 × 844 | 22:06:11 | `503` simulado → Enter en «Reintentar carga de direcciones» → `200 {"data":[]}` real · `fd0f6ccb-89e9-4e72-a5ab-1dd8299bad05` | [Error](vacio-real/v010-503-controlado-movil.png) · [Formulario recuperado](vacio-real/v010-vacio-tras-reintento-movil.png) |

El `503` se inyectó en Playwright para verificar la reacción de la pantalla. La lista vacía quedó oculta mientras se mostraba el error y reapareció tras el GET exitoso. Las capturas ocultan el encabezado de cuenta y los campos. El carrito de esta cuenta estaba vacío. El alcance de la corrida fueron las consultas de direcciones y sus estados en pantalla.

Los dos casos coinciden con las filas «Sin direcciones» y «Servicio no disponible» de la [spec V-010](https://github.com/Taller-SW-Web/G1-Marketplace-SPECS/blob/main/SPECS/ui/vistas/V-010-direccion-envio.md). Para el cierre de [Frontend #154](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/issues/154) quedan la publicación y revisión de esta evidencia y la revisión de la matriz de estados del resto de las vistas.
