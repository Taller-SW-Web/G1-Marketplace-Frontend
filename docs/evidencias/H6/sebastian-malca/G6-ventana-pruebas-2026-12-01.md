# Plan de pruebas G6 · Marketplace · 1 y 3 de diciembre de 2026

## Ventanas y precondiciones

- Ventanas informadas por G6: 01/12/2026 y 03/12/2026, 09:00–13:00, America/Lima.
- Gateway temporal: `https://api-gateway.calmgrass-aec0b33c.chilecentral.azurecontainerapps.io/api/v1`.
- Coordinación: Gabriel Poma. Revisión de logs: Axel Cueva.
- Antes de iniciar, confirmar qué ventana usará el equipo, que G6 reactivó Azure y habilitó la regla CROSS_SELL “Completa tu Equipamiento”.
- **Actualización 01/12 02:46 UTC:** G6 aprobó para `modulo-marketplace` (audiencia `api-productos`) los scopes `recomendaciones:leer`, `promociones:evaluar` y `cupones:validar`; `catalogo:leer` sigue autorizado.
- G7 debe emitir un JWT de servicio vigente para Marketplace con `sub=modulo-marketplace`, `tipo=servicio`, `aud` que incluya `api-productos` y los cinco grants: `precios:leer`, `inventario:disponibilidad:leer`, `recomendaciones:leer`, `promociones:evaluar`, `cupones:validar`.
- G7 confirmó que el BFF puede pedir un JWT fresco en `POST https://g7-auth-service.onrender.com/api/v1/auth/token` con `grant_type=client_credentials`, `client_id=modulo-marketplace` y el client secret; no se envía `audience`.
- **Resultado G7 · 01/12, 10:53 Lima:** emisión HTTP 200; claims validados para `sub=modulo-marketplace`, `aud` contiene `api-productos`, `scope`/scopes incluye `catalogo:leer` y `recomendaciones:leer` (también se recibieron los grants comerciales adicionales). JWT y secreto no se guardaron.
- **Lectura REAL de catálogo · 01/12, 10:53 Lima:** `GET /api/v1/productos?canal=MARKETPLACE&pagina=1&tamanio=1` respondió HTTP 200 con 1 producto; `X-Correlation-Id: 473608ae-285c-439b-b6d7-c20cb39fa351`. Lectura manual al Gateway, sin exponer el JWT. Este es el resultado de catálogo solicitado por G7 para registrar la integración.
- Para promociones/cupones, usar `customer_ref` igual al `sub` de un usuario de prueba de G7. No reutilizar el `sub` del token de servicio.
- Revisar vigencia y claims del JWT sin copiarlo a este documento ni a logs compartidos. Un UUID de correlación nuevo por solicitud.
- El flujo de aplicación usa el BFF server-side; además de las lecturas directas, F-015 se probó desde el controller/service real del Backend en un módulo Nest aislado sobre loopback, con llamadas salientes autenticadas a G7/G6. No se usó el navegador ni se mostró o guardó el JWT. La prueba local no equivale a un despliegue.

## Casos HTTP

| # | Operación | Solicitud de prueba | Resultado esperado |
| --- | --- | --- | --- |
| 1 | Precio F-012 | `GET /precios/skus/NIK-PITCH-05?canal=MARKETPLACE` | HTTP 200; regular 89.90 PEN, sin oferta, fallback global (`channel_id=null`). |
| 2 | Inventario F-014 | `POST /inventario/disponibilidad/comercial/verificar`; `channel_id=MARKETPLACE`, `fulfillment.mode=ENVIO_DOMICILIO`, `fulfillment_ref=FULFILLMENT_DEFAULT`, `NIK-PITCH-05 × 1`. | HTTP 200; `binding=false`; `SUFICIENTE`. No reserva stock. |
| 3 | Recomendaciones F-015 | `GET /recomendaciones?productoId=abab3400-46eb-58f7-78d5-8204418b60d9&canal=MARKETPLACE` | Tras activar la regla, HTTP 200 con candidatos adidas Entrada 22 y Nike Park VII. Confirmar precio/availability devueltos. |
| 4 | Evaluar beneficio F-024 | `POST /promociones/evaluar`; `ENTRENA5`, SKU `ADI-ENT22-AZU-M × 1`, `customer_ref` de usuario de prueba. | HTTP 200; original 59.00, descuento 2.95, total 56.05 PEN (`result_amount` autoritativo). |
| 5 | Validar cupón aceptado F-024 | `POST /cupones/validar`; mismos datos y `ENTRENA5`. | HTTP 200; `valid=true`, descuento 2.95, total 56.05 PEN. La validación no consume el cupón. |
| 6 | Validar cupón rechazado F-024 | `POST /cupones/validar`; misma cesta con `EQUIPATE5`. | HTTP 200; `valid=false`, `MONTO_MINIMO_NO_ALCANZADO`, descuento 0, total 59.00 PEN. Es rechazo de negocio, no fallo técnico. |

El contrato contempla además disponibilidad `INSUFICIENTE` e `INDETERMINADO`; no forzar cambios de stock para generar esos estados. Un 200 con recomendaciones vacías es un resultado comercial válido; un fallo técnico debe conservarse como error, no como lista vacía.

Los escenarios están separados para no contaminar resultados: `fixtures/nike-pitch.json` cubre F-012/F-014 con `NIK-PITCH-05`; `fixtures/adidas-shorts.json` cubre F-015/F-024 con `ADI-ENT22-AZU-M`. Son datos MOCK de resultados esperados, no llamadas ejecutadas, y no incluyen pedidos ni reservas.

Para F-024, el importe final se toma exclusivamente de `result_amount`; no se deriva de `original_amount - discount_amount`. Un rechazo HTTP 200 con `valid=false` es un resultado de negocio y no debe presentarse como promoción aplicada ni como fallo técnico.

## Registro de resultados (rellenar durante la ventana)

Para cada una de las seis llamadas, guardar fecha/hora Lima, método/ruta, status HTTP, `X-Correlation-Id`, resultado resumido y confirmación de Axel en logs. No guardar JWT, secretos ni datos personales. Si no se completan todas las llamadas dentro de una ventana, dejar el caso como pendiente para la siguiente.

| # | Fecha/hora Lima | HTTP | X-Correlation-Id | Resultado / confirmación de log |
| --- | --- | ---: | --- | --- |
| 1 | Pendiente | — | Pendiente | — |
| 2 | Pendiente | — | Pendiente | — |
| 3 | 01/12/2026 10:53 y 11:03 | 503 | `adc1059e-38e3-4109-a4ef-856a96b37347`; `fcd36f32-4453-4308-a35c-342dd79b3616` | F-015 directo G6 y luego por controller/service del Backend; la ruta BFF devolvió `RECOMMENDATIONS_UNAVAILABLE`, `X-Catalog-Source: REAL`. Revisar ambos IDs con Axel. |
| 4 | Pendiente | — | Pendiente | — |
| 5 | Pendiente | — | Pendiente | — |
| 6 | Pendiente | — | Pendiente | — |

### F-015 · consulta REAL · 01/12/2026

- G7 emitió un JWT fresco que pasó la validación local de `sub`, `aud=api-productos` y `recomendaciones:leer`.
- Llamada de lectura: `GET /api/v1/recomendaciones?productoId=abab3400-46eb-58f7-78d5-8204418b60d9&canal=MARKETPLACE`.
- HTTP 503, correlación `adc1059e-38e3-4109-a4ef-856a96b37347`. No se capturó un código de problema estructurado. G6/Axel debe localizar la llamada y confirmar por qué Promotions no respondió. No se reintentó.
- Un intento anterior (10:31, correlación `fe443708-d16a-44ae-b393-80bca85eddf1`) presentó el client secret directamente como Bearer y obtuvo 401; queda como intento de configuración anterior, no como prueba del grant. El flujo correcto es pedir un token fresco a G7.
- **Resultado al momento de la llamada:** catálogo REAL verificado (HTTP 200); F-015 quedó abierta por HTTP 503 y diagnóstico G6. Ver actualización de G6 más abajo.

### F-015 · prueba por el Backend · 01/12/2026

- El controller de catálogo del Backend resolvió el origen desde G6: `GET /api/v1/catalog/products?q=Nike&page=0&pageSize=48` devolvió HTTP 200 y encontró Nike Pitch (`productId=abab3400-46eb-58f7-78d5-8204418b60d9`, slug `pitch-inka-athletics`). Correlación `5b6d08ca-a83a-4b7f-ac3c-cf37e206299d`.
- Con ese slug se llamó al endpoint real del BFF: `GET /api/v1/catalog/products/pitch-inka-athletics/recommendations` → HTTP 503, `RECOMMENDATIONS_UNAVAILABLE`, `X-Catalog-Source: REAL`. `X-Request-Id`/correlación `fcd36f32-4453-4308-a35c-342dd79b3616`.
- El harness Nest fue local y aislado; controller, service y provider son los del checkout H6, y las llamadas de salida usaron JWT fresco de G7. Esto confirma que el BFF detecta el fallo REAL y no lo convierte en `200 []`; no acredita despliegue ni un caso positivo de recomendaciones.
- Diagnóstico instrumentado del adaptador Backend (checkout H6): el grant de G7 respondió HTTP 200; `GET /api/v1/productos/por-slug/pitch-inka-athletics?canal=MARKETPLACE` respondió HTTP 200; después `GET /api/v1/recomendaciones?productoId=abab3400-46eb-58f7-78d5-8204418b60d9&canal=MARKETPLACE` respondió HTTP 503 con código G6 `SERVICIO_NO_DISPONIBLE`. Correlación: `d11e2efe-d73f-4dd5-811d-aef111ee6ba7`.
- El adaptador clasificó la respuesta como `PROVIDER_HTTP_503` y el BFF la propagó como `RECOMMENDATIONS_UNAVAILABLE`. Para esta traza, la autenticación, la resolución de producto y el mapeo del Backend funcionaron; la respuesta fallida vino del endpoint de recomendaciones de G6. Es una prueba aislada con fuentes reales del checkout H6, no acredita el despliegue de producción ni descarta otros defectos independientes del Backend.
- **Actualización recibida de G6:** confirmaron que la verificación F-015 quedó completada con el HTTP 200 ya reportado; no se repetirá esa consulta. El timeout de Promotions al consultar Catálogo para validar Nike Pitch fue causa interna de G6. Promotions y la regla CROSS_SELL «Completa tu Equipamiento» están activos, con dos candidatos para Nike Pitch.
- **Revalidación del adaptador Backend · 02/12/2026, aprox. 16:13 Lima:** se ejecutó una sola lectura F-015 con el adaptador H6 local, `client_id=modulo-marketplace` y scope `recomendaciones:leer`, usando la URL directa del Gateway G6. El token de G7 respondió HTTP 200 y la resolución de Nike Pitch por slug respondió HTTP 200. El adaptador envió la consulta a `/api/v1/recomendaciones` con `X-Correlation-Id: 2e05f791-f1db-4c0e-a6aa-5c6a912805ea`, pero agotó su timeout local de 5 s antes de recibir respuesta; el resultado local fue `CATALOG_TIMEOUT` / `PROVIDER_TIMEOUT`. No se observó un status HTTP de G6 para esa consulta y no se reintentó. Es una llamada del adaptador local, no un despliegue del BFF.

### Revalidación única tras ampliar el timeout · 02/12/2026

- Se ajustó el código local para que solo el GET F-015 a `/api/v1/recomendaciones` espere hasta 8 s; token G7, resolución por slug y enriquecimiento de candidatos conservan el timeout predeterminado de 5 s.
- Aprox. 16:32 Lima, el adaptador local H6 hizo una sola lectura con `client_id=modulo-marketplace`, scope `recomendaciones:leer` y JWT fresco G7. El token respondió HTTP 200; la resolución de Nike Pitch por slug respondió HTTP 200.
- G6 devolvió HTTP 503 en `/api/v1/recomendaciones` después de 7.863 s. `X-Correlation-Id: 3201bc5e-c9b5-4fff-81d0-c80827873e2f`. El adaptador clasificó el upstream como `PROVIDER_HTTP_503`. No se reintentó ni se compartió el JWT o cuerpo de error.
- **Diagnóstico posterior de G6:** reconstruyeron la correlación y confirmaron que el HTTP 503 se originó dentro de Promotions; el Gateway solo propagó la respuesta. G6 atribuye el fallo al agotamiento del presupuesto interno de Recommendations por la latencia acumulada de consultas entre microservicios. No fue provocado por el timeout de Marketplace. G6 está abordando y validando el comportamiento internamente.
- **Estado/acción:** conservar el timeout de 8 s exclusivamente para este GET. G6 pidió no hacer otro intento ni cambiar la implementación hasta que su corrección esté desplegada y certificada; entonces coordinarán una nueva verificación.
- **Revalidación controlada después del despliegue G6 · 03/12/2026:** dentro de la ventana autorizada, el adaptador H6 local hizo el único GET solicitado con `client_id=modulo-marketplace`, scope `recomendaciones:leer` y JWT fresco de G7. Para `/api/v1/recomendaciones?productoId=abab3400-46eb-58f7-78d5-8204418b60d9&canal=MARKETPLACE`, G6 respondió **HTTP 200**; duración **5.038 s**; hora Lima **11:48:26**; `X-Correlation-Id: e0dfebd0-72a7-4848-9614-72a692d686d4`. La resolución del producto fuente y la consulta de ambos productos candidatos también respondieron 200. El adaptador devolvió dos tarjetas enriquecidas: adidas Entrada 22 (`ent22-inka-athletics`, orden 0) y Nike Park VII (`nike-park-vii-bv6708-010`, orden 1). Duración total del adaptador: 7.879 s. No se reintentó.
- Esta ejecución usó el código real del adaptador H6 de forma local/aislada; no es una verificación del BFF desplegado ni del render real en Frontend. Pendientes: revisión de trazas G6 y validar visualización REAL en Frontend.
- **Lectura por el BFF desplegado · 03/12/2026:** `GET /api/v1/catalog/products/pitch-inka-athletics/recommendations` respondió HTTP 200 en 393 ms a las 12:12:09 Lima, con `X-Catalog-Source: REAL` y `data: []`. **Auditoría posterior de G6:** no hubo ingreso al Gateway ni peticiones de negocio en Azure para esa hora; por eso la respuesta no acredita una lectura de G6 ni un resultado vacío comercial. Se envió `X-Correlation-Id: 98dda630-5915-4659-afcb-ece0bb0c077d`, pero el middleware H6 toma `X-Request-Id` como correlación entrante; el ID interno que pudo generar el BFF no quedó registrado en esta prueba. Operaciones debe revisar logs del BFF por hora/ruta, SHA/configuración, host upstream, respuesta recibida y posibles fallback/cache/mapeo. No se repitió la llamada, conforme a G6.
- **Nueva solicitud G6 para F-024:** informaron que corrigieron el 503 de evaluación de `ENTRENA5` y desplegaron el cambio en Azure Chile. Solicitaron un único `POST /api/v1/promociones/evaluar` con JWT fresco, cupón `ENTRENA5`, SKU `ADI-ENT22-AZU-M`, cantidad 1 y canal `MARKETPLACE`; piden compartir únicamente HTTP y `X-Correlation-Id`. No solicitan JWT, pedido ni reserva.
- **Identidad de evaluación:** se usó el `sub` de la cuenta cliente de prueba autenticada con MFA en G7 como `customer_ref`; no se guardó el UUID ni se usó el `sub` del token de servicio.
- **Resultado REAL F-024 · 02/12/2026 (Lima):** tras verificar la cuenta de prueba G7 con MFA y obtener un JWT de servicio fresco, se hizo el único `POST /api/v1/promociones/evaluar` solicitado con `ENTRENA5`, `ADI-ENT22-AZU-M` × 1, `MARKETPLACE` y `customer_ref` del usuario de prueba. Resultado: **HTTP 503**, `X-Correlation-Id: ad9e56ca-3d96-409d-a929-c3ea3d2a0704`. No se reintentó; no se consultó ni compartió el cuerpo de error, conforme a la instrucción de G6 de informar solo estado y correlación. No se creó pedido, no se reservó stock ni se validó/consumió el cupón.

## Adaptación BFF y estado de implementación

- Traducir precio G6 (snake_case) al `PriceDTO` del Marketplace.
- Traducir resultados G6 de disponibilidad a los estados del contrato FE sin inferir cantidades de stock que G6 no devuelve.
- F-015 ya devolvió HTTP 200 desde Recommendations y el adaptador local enriqueció los dos candidatos con slug y nombre; falta validar las tarjetas en el BFF desplegado y su renderizado REAL en el Frontend.
- Checkout FE envía `quoteId` y `couponCode` al BFF. Backend debe resolver líneas y `customer_ref`, ejecutar evaluación/validación G6 y mapear `valid=false` como rechazo comercial conforme al contrato FE actual (`COUPON_NOT_APPLICABLE`), manteniendo la cotización vigente.
- La URL directa y el JWT de servicio no se configuran ni exponen desde el navegador.

## Riesgo de autorización

La OpenAPI 0.7.0-rc.3 marca los scopes externos como pendientes de registro y la allowlist publicada de `recomendaciones:leer` solo enumera `modulo-chatbot`. G6 confirmó F-015 directa con HTTP 200. Tras su corrección certificada, la verificación local con timeout de 8 s obtuvo HTTP 200 de Recommendations a las 11:48:26 Lima del 03/12, duración 5.038 s, correlación `e0dfebd0-72a7-4848-9614-72a692d686d4`; el adaptador local enriqueció dos candidatos. Para F-024, el único POST de evaluación del 02/12 devolvió HTTP 503 (correlación `ad9e56ca-3d96-409d-a929-c3ea3d2a0704`); se informó solo estado y correlación, sin reintento.
