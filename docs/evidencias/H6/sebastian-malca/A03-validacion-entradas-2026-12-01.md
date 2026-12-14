# A03 · Validación de entradas en el Frontend (MOCK/LAB)

- **Fecha y hora:** 2026-12-01 00:57 (America/Lima, UTC-5)
- **Responsable:** Sebastián Malca
- **Categoría OWASP:** A03:2021 — Injection
- **Etiqueta:** **MOCK / LAB LOCAL**. Sin llamadas a G6, sin pedidos, sin reservas de stock y sin consumo de cupones.
- **Evidencia canónica del BFF, SAST y ZAP:** `G1-Marketplace-Backend/docs/evidencias/H6/seguridad/A03-validacion-entradas.md`.

## Qué se probó en el Frontend

### Búsqueda y filtros

- `criteriaError` rechaza SQL/XSS en `categoryIds`, `brandIds`, `sort`, `page`, parámetros desconocidos y parámetros duplicados.
- Una URL inválida no dispara la consulta de productos.
- `catalogHref` envía el texto como un único `q` codificado con `URLSearchParams`; no se emite HTML.
- `recoverCatalogHref` descarta los criterios inválidos y conserva la búsqueda válida.

### Cupón

- Se añadió el mismo formato público del BFF (`^[A-Za-z0-9_-]{3,30}$`) como preflight en `checkoutApi.applyBenefit`.
- Un código inválido responde `400 INVALID_COUPON_FORMAT` **sin llamar a `fetch`**; la cotización actual se conserva.
- Un código válido (`ENTRENA5`) sí se envía al BFF con `quoteId` y `couponCode`.

## Comandos y resultados

```powershell
npm run test:components -- tests/components/security-a03-input-validation.test.ts
# 1 archivo, 22/22 pruebas aprobadas

npm run test:components -- <6 archivos de checkout y seguridad>
# 6 archivos, 85/85 pruebas aprobadas

npm run typecheck
# Sin errores

npm run test:components
# 468/469 aprobadas; el único fallo es previo y ajeno:
# CategoryNavigation.test.tsx usa IDs qa-categoria-* y la implementación filtra UUID de G6
```

Semgrep local sobre `criteria.ts`, `Catalog.tsx`, `SearchBox.tsx` y `checkout/api.ts`: **0 hallazgos** (28 reglas, 4 archivos).

## Límites

- No es una prueba REAL de G6 ni de staging.
- No se ejecutó la suite del Backend por dependencias incompatibles en el checkout H6; su evidencia local está en el documento canónico.
- El DAST de ZAP corresponde a una instancia efímera local y sus 3 hallazgos medios son de cabeceras (A05), no de inyección.
