# FE #154 · retest autenticado de pedidos

Fecha del QA inicial: 07/12/2026 (Lima). Actualizaciones manuales: 08/12/2026. Repositorio: `Taller-SW-Web/G1-Marketplace-Frontend`. PR: [#241](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/pull/241), rama `fix/h5-154-orders-anonymous-auth`. El retest más reciente de V-010 corresponde al SHA `9735c09264336525f53fb236036b555fdec9c6e3`, deployment `dpl_EBNHNTXkrS3fxzBGn846FCPxwerm` (`READY`, target Preview `null`); se usó el [alias de la PR](https://g1-marketplace-frontend-git-fix-c6fed7-andres-projects-3859b690.vercel.app/). Las observaciones de V-005/V-008/V-009 y el primer estado de V-010 se hicieron antes en el deployment `dpl_BydBg7acVzWSYxbYYNJ6daZotwHf`, SHA `0f0d7d05c27a20132eb747241c1ec7bfd55742c0`.

## Sesión autenticada y pedidos

Giuliano completó el inicio de sesión con la cuenta QA en el navegador autorizado. Se comprobó:

| Paso | Resultado |
| --- | --- |
| `GET /api/v1/auth/session` | HTTP `200`, `authenticated: true`. |
| `GET /api/orders/me?page=0&pageSize=10` | HTTP `200`, `X-Orders-Source: REAL`; se renderizaron dos pedidos QA. |
| Abrir un pedido de la lista | `GET /api/orders/{id}` y `GET /api/orders/{id}/lines` respondieron HTTP `200`; se mostró la vista Detalle del pedido. |
| Abrir Seguimiento | Se mostró «El pedido aún no está en despacho» y no había alertas de error. |

La comprobación del API solo registró status, fuente y conteo. No se guardaron IDs, datos del pedido, respuesta JSON, credenciales ni códigos. Las peticiones de esta sección fueron GET; no se cambió ningún pedido. El seguimiento acredita únicamente el estado previo a despacho.

## Configuración usada y restaurada

Para habilitar el acceso durante el retest se alineó temporalmente `G1_WEB_ORIGIN` de **Render staging** con el alias del Preview #241. Tras el primer recorrido, la variable se restauró al alias QA que tenía antes: [Preview `qa/c001-staging`](https://g1-marketplace-frontend-git-qa-f233b3-andres-projects-3859b690.vercel.app/); el despliegue `dep-dcbojq3m8hqs7387ffg0` quedó `live` a las 04:39:35 UTC del 08/12/2026. Solo se modificó staging; no se tocó Production ni deployments oficiales.

El backend valida un solo origen exacto. Tras restaurar el alias QA, nuevas operaciones de autenticación iniciadas desde el alias #241 no están habilitadas con la configuración actual. Para que QA y la Preview #241 puedan iniciar sesión a la vez, hace falta permitir ambos orígenes en staging o coordinar otra ventana de cambio.

## Confirmación manual posterior · 08/12/2026

Giuliano indicó que se alineó temporalmente `G1_WEB_ORIGIN` de Render staging con el Preview #241, inició sesión y confirmó que cargaron la lista «Mis pedidos», el detalle de un pedido y el seguimiento; este último solo se comprobó antes del despacho. No compartió capturas ni IDs de request para esta segunda ejecución; se registra como QA reportado, sin trazabilidad por request. Luego se restauró Render staging al alias `qa/c001-staging`. El despliegue `dep-dcbpd2brjlhs73c9a0rg` quedó `live` a las 05:33:37 UTC del 08/12/2026 sobre el commit Backend `8c86e65ca5fb25e9cce71a209d93430700fc3991`.

## Revisión adicional de Inicio, carrito y favoritos · 08/12/2026

En la corrida autenticada anterior de esta Preview, el deployment Vercel era `dpl_BydBg7acVzWSYxbYYNJ6daZotwHf`, `READY`, SHA `0f0d7d05c27a20132eb747241c1ec7bfd55742c0`, `target: null` (Preview). En el navegador autenticado se hicieron lecturas GET y no se modificaron favoritos ni carrito.

| Vista | Resultado observado | Límite |
| --- | --- | --- |
| V-005 · Inicio | `GET /api/catalog/home` devolvió `200`, `X-Catalog-Source: REAL`, 11 categorías y 1 destacado. La UI mostró Categorías, Destacados y beneficios; las cuatro secciones `.home-reveal` tenían texto, `visibility: visible` y `opacity: 1`; no había `role=alert`. Se pausó el carrusel para la captura estable. [Captura sin encabezado de cuenta](../../UX-013-014-estados/retest/v005-preview-0f0d-home-2026-12-08.png). | Esta navegación confirma carga positiva y no repite la secuencia de falla/reintento. Giuliano reportó una secuencia anterior en el Preview `bae50c5`: timeout 100 ms, «Reintentar» 100 ms y luego 5000 ms, con resultados `503`, `503` y `200 REAL`. Las tres capturas de headers Network confirman los estados, horas y `X-Catalog-Source: REAL`, pero no muestran los clics ni verifican los timeouts: [503, 22:13:12 GMT](../../UX-013-014-estados/retest/v005-preview-bae50c5-network-221312-503.png), [503, 22:13:19 GMT](../../UX-013-014-estados/retest/v005-preview-bae50c5-network-221319-503.png), [200 REAL, 22:31:28 GMT](../../UX-013-014-estados/retest/v005-preview-bae50c5-network-223128-200-real.png). Una captura separada muestra JSON de home y la UI cargada, sin vincular ese estado por sí sola a un click/timeout específico: [Response y página cargada](../../UX-013-014-estados/retest/v005-preview-bae50c5-success-ui-response.png). El compare de commits no muestra cambios en `src/features/home` entre `bae50c5`, `0f0d7d0` y `9735c09`, así que el código Home no cambió; los límites de atribución se mantienen. El segundo `503` se correlaciona con `G7_TOKEN_UNAVAILABLE` antes de G6; no se verificó timeout activo ni correlación por request ID. No se atribuye falla a G6. |
| V-008 · Carrito | `GET /api/cart/current` devolvió `200` con estado `OK` y 1 línea; se mostró el resumen del carrito, sin alertas. | No apareció `X-Cart-Source`; no se guardaron nombres, IDs ni precios. No se prueba la degradación con un proveedor caído. |
| V-009 · Favoritos | La vista mostró «Aún no tienes favoritos», sin alertas. `GET /api/wishlist` devolvió `200` con lista vacía. | No apareció `X-Wishlist-Source` ni ID de request; no se atribuye la respuesta a una fuente REAL sin esa trazabilidad. |
| V-010 · Dirección | `GET /api/checkout/delivery-addresses` devolvió `503 CHECKOUT_BACKEND_MODE_DISABLED`. La página mostró el shell de checkout en modo demostración y no tuvo alertas. | Esta rama de Preview no tiene Checkout BFF habilitado; no se consultaron direcciones ni se creó una. No acredita el flujo integrado de direcciones. |

Los dos endpoints de wishlist/cart y sus estados vacíos/positivos ayudan a revisar la interfaz, pero no reemplazan la traza de G7 ni los casos negativos y recuperación.

## Retest de V-010 con Checkout BFF habilitado · 08/12/2026

Después del commit `9735c09264336525f53fb236036b555fdec9c6e3`, el deployment de Preview de Vercel `dpl_EBNHNTXkrS3fxzBGn846FCPxwerm` quedó `READY`, target `null` (Preview), bajo el alias de PR #241. Solo en el entorno Preview y la rama `fix/h5-154-orders-anonymous-auth` se crearon `CHECKOUT_MODE=bff` y `NEXT_PUBLIC_CHECKOUT_MODE=bff`; `MARKETPLACE_API_URL` siguió apuntando a Render staging.

Con sesión QA, en `/checkout/direccion`, `GET /api/checkout/delivery-addresses` y `GET /api/cart/current` respondieron `200`. La interfaz salió de loading, presentó una opción de dirección, no mostró alertas y dejó habilitado «Continuar». La respuesta de direcciones no se inspeccionó y no se conserva ni expone su contenido. Los encabezados no incluyeron marcador de fuente ni request ID del BFF, por lo que este resultado confirma el recorrido positivo FE→BFF en Preview, pero no permite atribuir la respuesta al proveedor G7.

No se pulsó «Continuar» ni se envió cotización, POST de dirección, pedido o pago. Esta observación positiva posterior complementa el `503 CHECKOUT_BACKEND_MODE_DISABLED` del deployment anterior; no borra ese antecedente ni cubre acciones de escritura o estados de error/recuperación.

## Alcance pendiente de FE #154

Este retest cubre la lectura autenticada de lista, un detalle y el estado de seguimiento anterior al despacho. Para V-010, el último deployment confirma el recorrido positivo FE→BFF en Preview y puede pasar a revisión independiente del estado visible; no confirma qué proveedor respondió, porque faltan marcador de fuente y request ID G7. No se inspeccionó el contenido de direcciones ni se ejecutaron escrituras. Para V-005, Giuliano reportó el orden de timeout/reintentos en el Preview `bae50c5`; las capturas de headers corroboran las tres respuestas y otra captura muestra JSON/UI cargados, pero las imágenes no prueban los clics ni los valores de timeout. `src/features/home` no cambió en los commits posteriores hasta `9735c09`, así que la evidencia sigue refiriéndose al código Home actual. Los límites son `G7_TOKEN_UNAVAILABLE` pre-G6 en uno de los `503`, timeout activo no verificado, correlación parcial por endpoint/hora y aceptación UX independiente pendiente; no se atribuye falla a G6. Siguen pendientes los demás estados de las 17 vistas, registro/recuperación de cuenta, favoritos, fallos integrados con recuperación en Catálogo y los escenarios V-011–V-014 de Checkout.

Por eso, FE #154 continúa abierta y no se marca como lista para revisión global. Este informe complementa el [registro previo del slice anónimo y de los retests](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/blob/0f0d7d05c27a20132eb747241c1ec7bfd55742c0/docs/evidencias/H5/giuliano/2026-12-07/FE154-orders-unauthenticated-preview.md).
