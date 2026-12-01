# Frontend #97 · QA de catálogo F-006/F-007 en nube

El 1 de diciembre de 2026 a las 16:49 UTC se probó el [Frontend público en Vercel](https://g1-marketplace-frontend.vercel.app) con Playwright y Chrome. Se usaron sesiones anónimas y consultas de lectura. La prueba capturó el fallo real del catálogo y su presentación en el navegador. El flujo sano queda pendiente de repetir.

El [último despliegue exitoso de `pruebas` encontrado en GitHub](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/actions/runs/45772207828/job/139747969216) registra `2301ab1fc4fd4600c1cbf5713a769b7c4a15a041`. Ese registro no permite confirmar el SHA exacto servido por el alias público durante esta corrida. Los identificadores de solicitud de abajo permiten correlacionar el intento con los registros del despliegue.

| Caso de aceptación | Resultado | Observación |
|---|---|---|
| Positivo REAL, inicio y catálogo | Bloqueado | El documento HTML devolvió `200`, pero `GET /api/catalog/home` y `GET /api/catalog/products` devolvieron `503 CATALOG_UNAVAILABLE` con `x-catalog-source: REAL`. No cargaron tarjetas. |
| Búsqueda sin coincidencias REAL | Bloqueado | La consulta `zzzxqf006qa20261201zxq` devolvió `503`. La UI conservó el estado de error y no presentó un estado vacío exitoso. |
| Error REAL | Observado | Inicio y catálogo mostraron un mensaje recuperable. El listado ofreció `Reintentar`; el BFF público devolvió el mismo `503 CATALOG_UNAVAILABLE` al consultarlo directamente. La causa detrás del BFF queda sin confirmar. |
| Timeout REAL | No ejecutado | No se observó `CATALOG_TIMEOUT` en esta corrida. Hace falta una condición controlada de timeout en QA. |
| Responsive y regresión mínima | Parcial | El estado de error se mostró sin desbordamiento horizontal a 1280×900 y 390×844. La búsqueda de un carácter devolvió `400 INVALID_SEARCH_QUERY`. Quedan pendientes tarjetas, flujo de búsqueda exitosa y navegación a ficha con datos reales. |

| Ruta | HTTP | `X-Request-Id` |
|---|---:|---|
| `/api/catalog/home` | 503 | `6f7ee458-33c0-4c07-8e44-fdd9c8b54da6` |
| `/api/catalog/products` | 503 | `e3d837b0-0c01-4c6f-bab0-79555d8e5eea` |
| `/api/catalog/products?q=zzzxqf006qa20261201zxq` | 503 | `06bd68bb-0f83-45f4-b30e-b744978e5dc0` |
| `/api/catalog/products?q=x` | 400 | `83f2a5ed-ebe4-421d-9dc5-70bff69239bd` |
| BFF de Marketplace `/api/v1/catalog/products` | 503 | `624c4721-c85e-4e85-9eba-7db596067e36` |

Los registros de Render del BFF confirman `CATALOG_UNAVAILABLE` y `http_access` con `503` para el identificador del listado desde Vercel a las 16:49:52 UTC y para la consulta directa al BFF a las 16:49:54 UTC. La correlación confirma que el BFF devolvió el error. Los registros de esos dos intentos no permiten atribuir la causa a un proveedor o configuración específicos.

Capturas del estado que se vio en [escritorio](catalogo-desktop.png) y [móvil](catalogo-mobile.png).

## Repetición del 1 de diciembre de 2026

A las 17:09 UTC se repitieron los GET de catálogo y la prueba de navegador contra el alias público. Inicio, listado y búsqueda sin coincidencias devolvieron nuevamente `503 CATALOG_UNAVAILABLE` con `x-catalog-source: REAL`. La consulta directa al BFF devolvió el mismo error. La búsqueda de un carácter siguió devolviendo `400 INVALID_SEARCH_QUERY`.

| Solicitud real | HTTP | `X-Request-Id` |
|---|---:|---|
| Inicio desde Vercel | 503 | `21762cc1-da41-4487-a9ff-fcdf2008b92a` |
| Listado desde Vercel | 503 | `06fc17fc-3c57-456d-8d2d-44c9a02a938d` |
| Búsqueda sin coincidencias desde Vercel | 503 | `8762408c-6472-417f-8731-cb634edc0198` |
| Listado directo desde el BFF | 503 | `61a17527-67bb-4dca-b81a-d6e8c2c79615` |

En otra sesión de Playwright se interceptaron localmente las respuestas de catálogo y se etiquetaron `MOCK`. Pasaron los tres casos controlados de la interfaz desplegada. El positivo mostró una tarjeta y un enlace a ficha. El vacío mostró la indicación de ausencia de resultados con cero tarjetas. El timeout mostró el mensaje específico y el botón `Reintentar`. Los tres casos equivalentes con el proveedor real siguen pendientes.

### Retest con las consultas de Giuliano

El 27 de noviembre, Giuliano registró dos respuestas `200 REAL` desde el BFF de Render. El [positivo](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/issues/49#issuecomment-7223199798) devolvió dos productos con `q=G6 QA Marketplace Desempate`, `sort=NAME_ASC`, `page=0` y `pageSize=2`. El [vacío](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/issues/49#issuecomment-7224544076) devolvió `data=[]` y `totalElements=0` con `q=giuliano-control-no-match-20261127`, `page=0` y `pageSize=2`.

El 1 de diciembre a las 17:19 UTC se ejecutaron esas mismas dos consultas en el BFF y a través de Vercel. Las cuatro devolvieron `503 CATALOG_UNAVAILABLE` con `x-catalog-source: REAL`. Los registros del BFF correlacionaron los cuatro identificadores con `PROVIDER_INVALID_RESPONSE` y `http_access` 503.

| Punto de entrada | Caso | `X-Request-Id` |
|---|---|---|
| BFF directo | Positivo | `53a17e0e-0251-4847-bba0-056f6935736d` |
| BFF directo | Vacío | `5c6d3727-5663-4cfd-95f4-f16368f2ee2c` |
| Vercel | Positivo | `e5d2e6a7-6f8b-409a-a4be-65e4535ef80c` |
| Vercel | Vacío | `472b5555-6908-4747-b8e7-21f33bb163c7` |

Render reportó el despliegue `dep-dc5c3l4ipgvc73bqdf2g` en estado `live`, con SHA Backend `1bfd193082f82f1ddf16b75b4cd2f1b28212f707`. El diagnóstico del BFF no identifica el fallo específico de transporte o respuesta y queda pendiente cotejarlo con el gateway de G6. Sigue pendiente verificar el SHA del alias de Vercel.

Mantener [Frontend #97](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/issues/97) abierta. Falta cotejar la traza del BFF con G6, repetir los casos pendientes cuando el servicio esté disponible y haya una ventana QA para el timeout, y obtener revisión de Jim Segovia.
