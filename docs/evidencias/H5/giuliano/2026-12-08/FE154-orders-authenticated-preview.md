# FE #154 · retest autenticado de pedidos

Fecha del QA inicial: 07/12/2026 (Lima). Actualización manual: 08/12/2026. Repositorio: `Taller-SW-Web/G1-Marketplace-Frontend`. PR: [#241](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/pull/241), rama `fix/h5-154-orders-anonymous-auth`, SHA comprobado `0f0d7d05c27a20132eb747241c1ec7bfd55742c0`. Preview: [alias de la PR](https://g1-marketplace-frontend-git-fix-c6fed7-andres-projects-3859b690.vercel.app/), deployment `dpl_BydBg7acVzWSYxbYYNJ6daZotwHf` (`READY`, Preview).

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

La Preview vigente de la rama es el deployment Vercel `dpl_BydBg7acVzWSYxbYYNJ6daZotwHf`, `READY`, SHA `0f0d7d05c27a20132eb747241c1ec7bfd55742c0`, `target: null` (Preview). En el navegador autenticado se hicieron lecturas GET y no se modificaron favoritos ni carrito.

| Vista | Resultado observado | Límite |
| --- | --- | --- |
| V-005 · Inicio | `GET /api/catalog/home` devolvió `200`, `X-Catalog-Source: REAL`, 11 categorías y 1 destacado. La UI mostró Categorías, Destacados y beneficios; las cuatro secciones `.home-reveal` tenían texto, `visibility: visible` y `opacity: 1`; no había `role=alert`. Se pausó el carrusel para la captura estable. [Captura sin encabezado de cuenta](../../UX-013-014-estados/retest/v005-preview-0f0d-home-2026-12-08.png). | Confirma la carga integrada positiva y que no queda en blanco tras cargar. No se reprodujo una falla ni el reintento en esta versión; la captura no prueba `503 → Reintentar → 200`. |
| V-008 · Carrito | `GET /api/cart/current` devolvió `200` con estado `OK` y 1 línea; se mostró el resumen del carrito, sin alertas. | No apareció `X-Cart-Source`; no se guardaron nombres, IDs ni precios. No se prueba la degradación con un proveedor caído. |
| V-009 · Favoritos | La vista mostró «Aún no tienes favoritos», sin alertas. `GET /api/wishlist` devolvió `200` con lista vacía. | No apareció `X-Wishlist-Source` ni ID de request; no se atribuye la respuesta a una fuente REAL sin esa trazabilidad. |
| V-010 · Dirección | `GET /api/checkout/delivery-addresses` devolvió `503 CHECKOUT_BACKEND_MODE_DISABLED`. La página mostró el shell de checkout en modo demostración y no tuvo alertas. | Esta rama de Preview no tiene Checkout BFF habilitado; no se consultaron direcciones ni se creó una. No acredita el flujo integrado de direcciones. |

Los dos endpoints de wishlist/cart y sus estados vacíos/positivos ayudan a revisar la interfaz, pero no reemplazan la traza de G7 ni los casos negativos y recuperación.

## Alcance pendiente de FE #154

Este retest cubre la lectura autenticada de lista, un detalle y el estado de seguimiento anterior al despacho. No acredita los demás estados de las 17 vistas, registro/recuperación de cuenta, favoritos, fallos integrados con recuperación en Catálogo, ni los escenarios de Checkout. Tampoco reemplaza la revisión UX independiente. V-005 conserva evidencia reportada de proveedor real y recuperación desde el navegador, pero el reintento automatizado para revisar el estado visual corregido en el Preview actual quedó esperando y no produjo nueva evidencia.

Por eso, FE #154 continúa abierta y no se marca como lista para revisión global. Este informe complementa el [registro previo del slice anónimo y de los retests](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/blob/0f0d7d05c27a20132eb747241c1ec7bfd55742c0/docs/evidencias/H5/giuliano/2026-12-07/FE154-orders-unauthenticated-preview.md).
