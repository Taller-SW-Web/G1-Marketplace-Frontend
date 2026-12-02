# FE #36 · F-010 · Retest de OPEN-03 y paginación

El 30/11/2026, Chrome 158.0.8127.36 pasó el recorrido en escritorio (1280 × 900) y móvil (390 × 844) en dos entornos. El navegador interceptó las respuestas de productos y filtros con datos sintéticos y devolvió `X-Catalog-Source: MOCK`. Los registros contienen las horas UTC y los parámetros de cada llamada interceptada. El fixture carece de `requestId` porque las respuestas se generaron en el navegador.

| Entorno | Fecha y hora UTC | Corte de UI | Resultado |
| --- | --- | --- | --- |
| [Web publicada](https://g1-marketplace-frontend.vercel.app/catalogo) | 30/11 15:53:56–15:54:05 | URL pública de Vercel. El SHA del runtime quedó sin confirmar. | 2/2 recorridos `MOCK`. [Registro](vercel-mock.json) |
| Build de producción local | 30/11 15:53:57–15:54:01 | Frontend `cee49260358252ab63bd59589503ab9743275877` de `main`. `npm ci --offline` y `npm run build` pasaron. | 2/2 recorridos `MOCK`. [Registro](main-local-mock.json) |

## Resultado por criterio

| Caso | Resultado en ambos entornos |
| --- | --- |
| Página válida fuera de rango | Desde `page=2` con `pageSize=1` y un total simulado de dos resultados, el HTTP 200 vacío mostró «Esta página ya no tiene productos» sin paginador inválido. La URL se mantuvo y se observó una sola consulta de productos antes de pulsar la acción. |
| Retorno explícito | «Volver a la primera página» pidió `page=0`. Conservó búsqueda, categoría, marca, rango de precio, tamaño y orden de la URL. El botón Anterior quedó deshabilitado. |
| Última página | «Siguiente» pidió `page=1` y mostró la segunda fila del fixture. Siguiente quedó deshabilitado. |
| Cambiar orden | Desde la última página, cambiar a «Nombre: A a Z» quitó `page` de la URL y consultó la primera página con los demás criterios. |
| Aplicar filtro | Desde la última página, aplicar el nuevo precio máximo de S/90 reinició la página y conservó la búsqueda y el orden. En móvil se aplicó desde el diálogo de filtros. |
| URL inválida | Con `page=-1`, se mostró el aviso de criterios y no se solicitó el listado. «Volver al catálogo» volvió a página 0 con los criterios válidos. |

## Capturas del navegador en Vercel

| Estado | Escritorio | Móvil |
| --- | --- | --- |
| Estado vacío y acción de regreso | [1280 px](1280-fuera-de-rango.png) | [390 px](390-fuera-de-rango.png) |
| Primera página tras pulsar el botón | [1280 px](1280-primera-pagina.png) | [390 px](390-primera-pagina.png) |

## Reproducción y alcance

Abrir `/catalogo?q=running&categoryIds=running&brandIds=mock-brand&minPrice=10&maxPrice=100&pageSize=1&sort=NAME_DESC&page=2` en un contexto limpio de Chrome. Interceptar `GET /api/catalog/products` con dos filas sintéticas, una por página. Responder a la página 2 con HTTP 200, `data=[]` y `page={number:2,size:1,totalElements:2,totalPages:2}`. Servir categoría Running y marca QA como fixtures de filtros. Seguir las acciones de la tabla. Los registros muestran la secuencia de páginas interceptada en cada tamaño.

En el [retest previo de FE #36](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/issues/36#issuecomment-7227941389) faltó la acción «Volver a la primera página». En esta ejecución sí se observó en la web publicada y en el build local identificado. La [evidencia REAL de API de BE #61](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/issues/61#issuecomment-7226499772) corresponde a un retest anterior y acredita el caso fuera de rango en el BFF. La prueba de navegador actual usó respuestas interceptadas. Sigue pendiente contrastar la navegación con un conjunto G6 real en el despliegue acordado y obtener revisión independiente de FE #36.
