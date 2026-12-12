# F-015 · Avance de Frontend (MOCK)

- **Fecha:** 30/11/2026.
- **Etiqueta:** MOCK · respuestas del proxy/BFF simuladas localmente; no se llamó a G6 ni a producción.
- **Comando:** `npm run test:components -- tests/components/product-recommendations.test.tsx tests/catalog/product-commerce.test.tsx`.
- **Resultado:** 2 archivos y 26 pruebas aprobadas. `npm run typecheck` correcto.
- **Cambios:** el adaptador F-015 devuelve estados discriminados `ready`, `empty` o `error`. Un HTTP 200 con `data: []` es vacío de negocio; HTTP no exitoso, error de transporte o respuesta inválida siguen siendo errores. Se validan slug, URL de imagen HTTPS, precio, orden, duplicados, producto de origen y máximo de ocho tarjetas. La UI omite vacíos/errores sin bloquear el detalle.
- **Renderizado:** las tarjetas validadas del BFF se muestran con enlace, texto alternativo y precio únicamente cuando está presente. No se inventa precio cero ni se reordena la respuesta.
- **Pendiente Backend:** G6 devuelve producto ID, tipo, prioridad/orden, precio actual y disponibilidad, pero no slug, nombre ni imagen. El BFF debe enriquecer y normalizar candidatos antes de responder al Frontend.
- **Pendiente REAL:** grant G7 efectivo para `recomendaciones:leer`, regla CROSS_SELL activa en G6, solicitud en ventana y confirmación en logs. Este documento no acredita integración real.
- **Actualización 01/12:** 2 archivos / 29 pruebas aprobadas y typecheck correcto. Se añadió la restricción de imagen al host exacto `slzglmtiyrzygpkiuthf.supabase.co` y a la ruta `/storage/v1/object/public/catalog-products/`, la conservación del `presentationOrder` de G6 sin reordenar, las tarjetas enriquecidas, la respuesta vacía y el error técnico. Sigue siendo MOCK hasta completar la ventana G6.
