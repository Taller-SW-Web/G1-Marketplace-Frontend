# FE #154 · retest autenticado de pedidos

Fecha de QA: 07/12/2026 (Lima). Repositorio: `Taller-SW-Web/G1-Marketplace-Frontend`. PR: [#241](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/pull/241), rama `fix/h5-154-orders-anonymous-auth`, SHA comprobado `0f0d7d05c27a20132eb747241c1ec7bfd55742c0`. Preview: [alias de la PR](https://g1-marketplace-frontend-git-fix-c6fed7-andres-projects-3859b690.vercel.app/), deployment `dpl_BydBg7acVzWSYxbYYNJ6daZotwHf` (`READY`, Preview).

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

Para habilitar el acceso durante el retest se alineó temporalmente `G1_WEB_ORIGIN` de **Render staging** con el alias del Preview #241. Después de completar las lecturas, la variable se restauró al alias QA que tenía antes: [Preview `qa/c001-staging`](https://g1-marketplace-frontend-git-qa-f233b3-andres-projects-3859b690.vercel.app/). El despliegue de restauración `dep-dcbojq3m8hqs7387ffg0` quedó `live` a las 04:39:35 UTC del 08/12/2026, SHA Backend `2ab8ec74514c5f260cd48c2d3a218a4d236cf521`. Solo se modificó staging; no se tocó Production ni deployments oficiales.

El backend valida un solo origen exacto. Tras restaurar el alias QA, nuevas operaciones de autenticación iniciadas desde el alias #241 no están habilitadas con la configuración actual. Para que QA y la Preview #241 puedan iniciar sesión a la vez, hace falta permitir ambos orígenes en staging o coordinar otra ventana de cambio.

## Alcance pendiente de FE #154

Este retest cubre la lectura autenticada de lista, un detalle y el estado de seguimiento anterior al despacho. No acredita los demás estados de las 17 vistas, registro/recuperación de cuenta, favoritos, fallos integrados con recuperación en Catálogo, ni los escenarios de Checkout. Tampoco reemplaza la revisión UX independiente. V-005 conserva evidencia reportada de proveedor real y recuperación desde el navegador, pero el reintento automatizado para revisar el estado visual corregido en el Preview actual quedó esperando y no produjo nueva evidencia.

Por eso, FE #154 continúa abierta y no se marca como lista para revisión global. Este informe complementa el [registro previo del slice anónimo y de los retests](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/blob/0f0d7d05c27a20132eb747241c1ec7bfd55742c0/docs/evidencias/H5/giuliano/2026-12-07/FE154-orders-unauthenticated-preview.md).
