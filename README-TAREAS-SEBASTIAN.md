# Tareas de Sebastián Malca — G1 Marketplace Frontend

> **Nota sobre las fuentes:** los archivos `00-LEEME.md`, `matriz-estado-F001-F040.md` y `personas/Sebastián.md` **no se encontraron** en el repositorio. Este README se generó a partir de las evidencias existentes en `docs/` relacionadas con Sebastián Malca:
> - `docs/INTEGRACION-SEBASTIAN-H3-2026-10-17.md`
> - `docs/evidencias/h3/EVIDENCIA-H3-SEBASTIAN-MALCA-TASK-F011-FE-001.md`
> - `docs/evidencias/H4/sebastian-malca/F012-F015-QA-FUNCIONAL.md`
> - `docs/evidencias/H4/sebastian-malca/F012-F015-MOCK.md`
> - `docs/evidencias/H4/sebastian/2026-11-06-f013-imagen-sku.md`

---

## Resumen ejecutivo

| Ámbito | Rama | PR | Backend | Etiqueta de datos | Estado |
|--------|------|-----|---------|-------------------|--------|
| H3 — F-011 Ficha de producto | `feat/h3-f011-f015-detalle-de-producto` | #7 (draft → develop, aprobación pendiente, revisor: Giuliano MaPe) | integrado en CI (commit fijo) | MOCK | Cerrado / entregado |
| H4 — F-012…F-015 Detalle comercial | `feat/h4-f012-f015-detalle-comercial` | #107 (base develop) | #232 | MOCK | Cerrado / entregado |
| F-013 (nov.) — Imagen de variante + SKU al carrito | — | — | — | MOCK (local) | Cerrado / entregado |

Todas las pruebas se ejecutaron con datos **MOCK** (vía proxy BFF `/api/catalog/*`). No acreditan datos REALES ni sustituyen las tareas de integración real `TASK-F0xx-INT-001`, que quedan **bloqueadas por I-01** (ruta/auth/payload de Productos y Ofertas sin homologar).

---

## 1. H3 — F-011: Ficha de detalle de producto

**Evidencia:** `docs/evidencias/h3/EVIDENCIA-H3-SEBASTIAN-MALCA-TASK-F011-FE-001.md`  
**Fecha:** 2026-10-15 (consumo de `returnTo`: 2026-10-16; cierre de feedback del revisor: 2026-10-17)

### Tareas realizadas
1. **Máquina de estados F-011:** definición de `loading | ready | not_available | error` y mapeo a códigos HTTP del contrato `API-F011-001`.
2. **Feature de catálogo:** implementación de `src/features/catalog/` (types, fixtures, services, hooks, components) y la ruta `src/app/productos/[slug]/page.tsx`.
3. **Proxy compartido:** extensión de `src/app/api/catalog/[...path]/route.ts` para `products/{slug}` con validación de slug.
4. **Estilos:** bloque CSS F-011 añadido al final de `src/app/globals.css` (galería, visor, estados, responsive).
5. **Handoff `returnTo`:** nuevo `src/features/catalog/returnTo.ts` con `sanitizeReturnTo` (sólo rutas internas, prefijo `/` único, sin `//`/`\` ni chars de control, ≤512; resto cae a `/catalogo`). Consumido en enlaces "Volver al catálogo" y migra "Catálogo".
6. **Revisión visual:** 5 estados en navegador (desktop 1280×900 y mobile 390×844) y ciclo de foco del visor.
7. **Cierre de feedback del revisor (2026-10-17):**
   - Modo MOCK pasa por el BFF (`BFF_MODE=mock` vive en el backend); aviso `[MOCK]` derivado de `meta.source` (data-driven, reproducible en build limpio).
   - HTTP 404 real con gate server-only en `page.tsx` + nuevo `not-found.tsx` de la ruta (estado neutral RC-F-011-03: «Producto no disponible» + «Volver al catálogo»).
   - Spec nueva `tests/product-detail.e2e.spec.ts` con 6 casos.
8. **Corrección de errores de API — Problem Details + `X-Request-Id`:** lógica del proxy extraída a `src/app/api/catalog/bff-proxy.ts` (ruta como orquestador fino, testeable sin `next/server`). Propaga o genera `X-Request-Id` y responde errores propios en sobre `application/problem+json` (`{type, title, status, code, instance, requestId}`).
9. **Tests unitarios:** 8 tests nuevos en `tests/catalog/bff-proxy.test.ts`.

### Reglas de negocio cubiertas (F-011)
- RC-F-011-01: anterior deshabilitado en la 1.ª tarjeta; siguiente deshabilitado en la última.
- RC-F-011-02: imagen fallida → respaldo "Imagen no disponible", h1 y descripción visibles.
- RC-F-011-03: `not_available` neutral (sin "inactivo"/"privado"), enlace a `/catalogo`; además con HTTP 404 real.
- RC-F-011-04: Escape cierra y restaura el foco del visor O-002.
- RC-F-011-05: descripción con `<script>` no se inyecta ni se ejecuta (sin `dangerouslySetInnerHTML`).

### Verificación ejecutada (F-011)
| Comando | Resultado |
|---------|-----------|
| `npm run typecheck` | ✅ 0 errores |
| `npm run lint` | ✅ 0 errores / 0 warnings |
| `npm run test:components` | ✅ 161/161 (20 suites) |
| `npm run build` | ✅ `ƒ /productos/[slug]` |
| `npm run test:e2e` | ✅ 6/6 (reproducible con BFF NestJS local en MOCK) |

### Especs contrastadas
`funcional/F-011`, `ui/F-011`, `contrato-api/F-011`, `componentes-react/F-011`, `ui/overlays/O-002`, `ui/vistas/V-007` (sistema DS-001).

### Puertas que bloquean integración REAL (F-011)
- **I-01:** ruta/auth/payload de Productos y Ofertas sin homologar.
- Sin I-01 → `TASK-F011-INT-001` permanece **Bloqueado**.

---

## 2. H4 — F-012…F-015: Detalle comercial (precio, variantes, disponibilidad, relacionados)

**Evidencia:** `docs/evidencias/H4/sebastian-malca/F012-F015-QA-FUNCIONAL.md` y `docs/evidencias/H4/sebastian-malca/F012-F015-MOCK.md`  
**Autor:** Sebastian Malca · **Revisor:** Giuliano Macchiavello (@GiulianoMaPe) · **Fecha:** 2026-10-26 · **Rama:** `feat/h4-f012-f015-detalle-comercial` · **PR:** #107 · **Backend:** #232

### Alcance entregado por funcional

| Funcional | Capa de datos | Hooks | Componentes |
|-----------|---------------|-------|-------------|
| F-012 | `types/product-price.types.ts`, `services/product-price.service.ts`, `services/problem-code.ts`, `money.ts` | `hooks/useProductPrice.ts` | `ProductPriceRegion.tsx`, `PriceDisplay.tsx` |
| F-013 | `types/product-variants.types.ts`, `services/product-variants.service.ts` | `hooks/useProductVariants.ts` | `ProductVariantsRegion.tsx`, `VariantSelector.tsx`, `SelectionSummary.tsx` |
| F-014 | `types/product-availability.types.ts`, `services/product-availability.service.ts` | `hooks/useProductAvailability.ts` | `AvailabilityRegion.tsx` |
| F-015 | `types/product-recommendations.types.ts`, `services/product-recommendations.service.ts` | `hooks/useRelatedProducts.ts` | `RelatedProductsRegion.tsx`, `RelatedProducts.tsx` |
| Integración | — | — | `ProductCommerce.tsx` dentro de `ProductDetailContainer.tsx`; `RelatedProductsRegion` bajo el detalle |

Transversal: allowlist del proxy en `src/app/api/catalog/bff-proxy.ts` (`price`, `variants`, `availability`, `recommendations`) y estilos con tokens DS-001 en `src/app/globals.css`.

### Flujo de integración
`ProductCommerce` es el único contenedor que ejecuta `useProductVariants`, `useProductPrice` y `useProductAvailability`. Las regiones de precio, variantes y disponibilidad son presentacionales (no llaman servicios). `RelatedProductsRegion` ejecuta `useRelatedProducts` de forma independiente para no bloquear la ficha.

Flujo: variante seleccionada → SKU único → consultas de precio y disponibilidad por SKU → CTA F-016 habilitado sólo con precio listo y disponibilidad conocida.

---

### F-012 — Precio, oferta y descuento (issue #40)

| Caso | Regla | Nivel | Resultado |
|------|-------|-------|-----------|
| Precio derivado de importes autoritativos; descuento 15 % | CA-F012-01/02 | componente/servicio | ✅ |
| Sin oferta no se inventa 0 % | RC-F-012-02 | componente + E2E (`demo 2`) | ✅ |
| Oferta caducada retira badge, referencia y descuento | RC-F-012-03 | unidad (`normalizePrice`) | ✅ |
| Sin SKU no se consulta ni hereda precio ajeno | RC-F-012-01 | componente + E2E (`variable`) | ✅ |
| Error de precio no oculta descripción/especificaciones | RC-F-012-04 | componente | ✅ |
| Errores 409/422/502/503/504 tipados | contrato | servicio | ✅ |
| Transiciones `waiting_for_variant → loading → regular/sale → unavailable` | estados | componente | ✅ |

**Reglas F-012:**
- RC-F-012-01: sin SKU aplicable no se consulta ni se hereda precio ajeno; producto con variantes muestra «Selecciona una opción para ver el precio».
- RC-F-012-02: sin oferta vigente no se inventa 0 % de descuento.
- RC-F-012-03: oferta caducada retira badge, precio de referencia y descuento a la vez (`normalizePrice`).
- RC-F-012-04: error de precio se muestra dentro de su región con reintento; descripción y especificaciones siguen visibles.
- Importes en `es-PE` con `Intl.NumberFormat` (NBSP: `S/ 254.90`).

---

### F-013 — Selección de atributos y variante (issue #42)

| Caso | Regla | Nivel | Resultado |
|------|-------|-------|-----------|
| Combinación inválida elimina el SKU previo | RC-F-013-01 | unidad (`pruneSelection`) + componente | ✅ |
| Variante agotada sigue siendo seleccionable | RC-F-013-02 | componente | ✅ |
| Producto simple no renderiza selector | RC-F-013-03 | componente + E2E (`demo`) | ✅ |
| Cambio de combinación consulta precio/stock del SKU nuevo | RC-F-013-04 | componente + E2E (`variable`) | ✅ |
| SKU ausente/duplicado o combinación repetida → 502 | contrato | servicio | ✅ |
| Teclado/foco/`aria-pressed`/`aria-describedby`/resumen `aria-live` | accesibilidad | componente | ✅ |

**Reglas F-013:**
- RC-F-013-01: al cambiar un atributo se poda la selección incompatible y se elimina el SKU anterior; nunca se conserva una combinación inválida.
- RC-F-013-02: variante agotada sigue siendo seleccionable; el estado de stock lo comunica F-014, no el selector.
- RC-F-013-03: producto simple (`hasVariants: false`) no renderiza selector.
- RC-F-013-04: al resolver un SKU nuevo se consultan precio y disponibilidad de ese SKU y desaparecen los del anterior.
- Accesibilidad: grupos con `role="group"` + `aria-labelledby`, `aria-pressed`, valores incompatibles deshabilitados con explicación y resumen con `aria-live="polite"`.

---

### F-014 — Disponibilidad (issue #44)

| Caso | Regla | Nivel | Resultado |
|------|-------|-------|-----------|
| 503 de inventario no se presenta como agotado | RC-F-014-01 | componente + servicio | ✅ |
| Sin SKU no hay consulta ni estado ficticio | RC-F-014-02 | componente | ✅ |
| Respuesta del SKU anterior se descarta | RC-F-014-03 | componente (clave `slug:sku:intento`) | ✅ |
| No se renderizan cantidades ni ubicaciones | RC-F-014-04 | componente + E2E | ✅ |
| Tres estados por SKU (`AVAILABLE`/`STOCK_LOW`/`OUT_OF_STOCK`, demo 3, demo 5) | contrato | servicio + E2E | ✅ |
| Estado no homologado (`INDETERMINADO`) rechazado como 502 | G-G6-COMPAT (pendiente) | servicio | ✅ (defensivo) |

**Reglas F-014:**
- RC-F-014-01: un 503/502/504 de inventario se muestra como error con reintento y **nunca** como «Agotado».
- RC-F-014-02: sin SKU no se ejecuta la consulta ni se muestra un estado ficticio.
- RC-F-014-03: respuesta indexada por `slug:sku:intento`, así que una respuesta del SKU anterior se descarta.
- RC-F-014-04: sólo se renderiza texto e icono; no se muestran cantidades ni ubicaciones.
- Estados admitidos: `AVAILABLE`, `STOCK_LOW`, `OUT_OF_STOCK`. `INDETERMINADO` queda pendiente de G-G6-COMPAT y hoy invalida la respuesta (502 tipado).

---

### F-015 — Productos relacionados (issue #46)

| Caso | Regla | Nivel | Resultado |
|------|-------|-------|-----------|
| Vacío omite título y sección | RC-F-015-01 | componente | ✅ |
| Fallo técnico degrada a `[]` sin afectar la ficha | RC-F-015-02 | componente + servicio | ✅ |
| `price: null` no se convierte en 0 | RC-F-015-03 | componente | ✅ |
| Cada tarjeta navega a `/productos/{slug}` sin SKU | RC-F-015-04 | componente + E2E | ✅ |
| Orden del BFF, máximo 8, sin producto origen ni duplicados | contrato | servicio | ✅ |

**Reglas F-015:**
- RC-F-015-01: arreglo vacío omite título y sección completos.
- RC-F-015-02: fallo técnico degrada a `[]` y no afecta la ficha.
- RC-F-015-03: `price: null` no muestra importe; nunca se presenta `0`.
- RC-F-015-04: cada tarjeta navega a `/productos/{slug}`; no requiere SKU.
- Respeta el orden del BFF (`presentationOrder`); máximo 8 tarjetas.

---

### Integración F-016 (CTA del carrito)

El CTA se habilita sólo con precio listo y disponibilidad `AVAILABLE`/`STOCK_LOW`; `LOADING` y `ERROR` no muestran un CTA engañoso y `waiting_for_sku` se traduce a `UNSELECTED`. El payload sigue siendo `productId`; la integración de carrito por SKU queda fuera de este slice.

### Verificación ejecutada (H4 F-012…F-015)
| Comando | Resultado |
|---------|-----------|
| `npm run typecheck` | ✅ OK |
| `npm run lint` | ✅ OK (1 warning preexistente en `OrdersHistory.tsx`) |
| `npm run test:components` | ✅ 227/227 |
| `npm run test:server` | ✅ 73/73 |
| `npm run build` | ✅ OK |
| Playwright `tests/product-commerce.e2e.spec.ts` + `tests/product-detail.e2e.spec.ts` | ✅ 10/10 (34.4 s) |

**Pruebas nuevas:** 25 (18 en `tests/catalog/product-commerce.test.tsx`, 7 en `tests/catalog/bff-proxy.test.ts`) y actualización de `tests/catalog/useProductDetail.test.tsx` y `tests/product-detail.e2e.spec.ts`.

### Hallazgos y retest (H4)
1. Gate `sca-all` del CI falló por aviso alto en `happy-dom@21.0.1` (CVE-2026-33943) → actualizado a `happy-dom@21.0.4`; `npm audit` → 0 vulnerabilidades. ✅ Corregido y reprobado.
2. Prueba E2E de F-011 asumía que la ficha no mostraba precio/stock; con F-012…F-015 quedó obsoleta → actualizada para exigir precio, oferta, disponibilidad y relacionados. ✅ Reprobado.
3. `fetchProductAvailability` requiere el argumento `sku` explícito en pruebas → ajustada la llamada a `undefined`. ✅ Reprobado.

No se encontraron defectos funcionales abiertos en el alcance cubierto.

### Pendientes de acuerdo (H4)
1. **G-G6-COMPAT:** tres estados vs cuatro con `INDETERMINADO`.
2. **F-015 / G6:** fuente y permiso de recomendaciones; etiquetado UX (Cross-sell/Upsell) aún sin definir.
3. **DS-001:** definir si los estilos de precio/variantes/disponibilidad pasan al sistema de diseño o quedan en la feature.
4. **INT:** `TASK-F012..F015-INT-001` no se cierran; dependen de I-01.

---

## 3. F-013 (noviembre) — Imagen de variante y SKU al carrito

**Evidencia:** `docs/evidencias/H4/sebastian/2026-11-06-f013-imagen-sku.md`  
**Fecha:** 06/11/2026 · Modo: MOCK (local) · No acredita integración desplegada

### Fallos corregidos

**1. La galería no cambiaba con la variante**
- La ficha pasaba a `ProductGallery` sólo `product.media`; el `image` de cada variante del contrato F-013 no se usaba.
- Nuevo `withVariantImage()` (`src/features/catalog/galleryMedia.ts`): antepone la imagen de la combinación elegida, reutiliza la entrada si ya existe y no duplica la galería.
- `ProductDetailContainer` eleva la imagen de la variante y la comparte con la galería y el visor ("Ampliar imagen" abre la vista correcta).
- Sin variante elegida se conserva la misma referencia de medios, para no reiniciar la selección de la galería en cada render.

**2. El carrito perdía el SKU seleccionado**
- `ProductCommerce` resolvía `selectedSku`, pero `AddToCartAction` despachaba `{ productId, quantity: 1 }` sin SKU.
- `AddToCartAction` acepta `sku` y lo incluye en el payload cuando existe.
- `ProductCommerce` pasa el SKU de la variante válida. Sin SKU (producto simple) el payload conserva la forma anterior.

### Verificación (F-013 nov.)
- `tests/catalog/galleryMedia.test.ts`: 4 casos del combinador.
- `tests/catalog/f013-variant-identity.test.tsx`: galería, visor y payload del CTA.
- `tests/components/cart-add.test.tsx`: SKU en el payload.
- `npm run test:components`: 45 archivos, 392 pruebas PASS.
- `npm run typecheck` y `eslint` sobre archivos tocados: PASS.

### Límite
Sin verificación contra G6 (ventana de Azure cerró el 06/11 a las 13:00 Lima). Evidencia local con BFF MOCK.

---

## Hallazgo transversal: gate del carrito

`ProductDetailContainer` mantiene `canAddToCart = showCart && state.source === "MOCK"` (desde commit `78307b9c`, Leonidas, 18/10). Es una restricción intencional, coherente con el retiro del CTA simulado de la ficha y con el estado del corte: mientras I-01 no cierre, la ficha REAL no tiene precio ni disponibilidad autoritativos y no debe permitir comprar. No se cambió el gate; la habilitación del carrito en REAL se decide al cerrar F-012/F-014.

---

## Métricas globales de Sebastián

| Métrica | Valor |
|---------|-------|
| Funcionalidades entregadas | F-011, F-012, F-013, F-014, F-015 (+integración F-016 CTA) |
| PRs | #7 (H3 F-011), #107 (H4 F-012…F-015) |
| Backend vinculado | #232 (G1-Marketplace-Backend) |
| Tests componentes H3 | 161/161 |
| Tests componentes H4 | 227/227 |
| Tests server H4 | 73/73 |
| Tests F-013 (nov.) | 392 pruebas en 45 archivos |
| E2E H4 | 10/10 |
| Etiqueta de datos | MOCK (todas) |
| Bloqueo real | I-01 (sin homologar Productos y Ofertas) → `TASK-F0xx-INT-001` bloqueado |
