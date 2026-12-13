# FE #143 — shell de Home

Fecha: 2026-12-07
Base: `origin/develop` `187d0c152371c36744e2990b23d47154c64d517a`
Mockup: Figma `537:560`; desktop `537:477` / `537:663`; mobile `537:711`.

## Cambios locales

- Añadida la banda de 34 px con fondo `--surface-ink`, texto `--text-inverse` y el copy exacto “Descubre las ofertas del catálogo”; no tiene botón ni destino, como en el mockup.
- En escritorio, `CategoryNavigation` usa enlaces de categorías del API de Home y comparte fila con marca, búsqueda y accesos desde 1024 px. En tablet se conserva una segunda fila para que los elementos quepan.
- En móvil, se conserva la fila de menú, marca y accesos, con `SearchBox` siempre visible debajo. SearchBox mantiene sus sugerencias, Escape, selección por teclado y submit. El header reducido de checkout conserva su alcance.
- El nav crea links únicamente desde IDs/nombres recibidos de categorías reales. No se agregó alias para Black Friday ni un filtro `/ofertas`.

## Límite de “Ofertas” y datos G6

El contrato FE `HomeDTO` contiene `categories` y `featuredProducts`; `CatalogFiltersDTO` contiene `categories` y `brands`. No se encontró una categoría ni un filtro de Ofertas. La banda es editorial y no dirige a resultados de oferta. Los nombres/categorías del nav siguen dependiendo de la respuesta G6.

Retest de sugerencias informado desde el Preview de staging: `GET /api/catalog/products?q=nike&pageSize=3` respondió `200`, `X-Catalog-Source: REAL`, `X-Request-Id: 4ef29e0b-584c-413b-a47c-8d2187bf1e82`; se observaron dos productos QA homónimos, `Marca Nike` y categoría `Balones`. Ese corte confirma funcionamiento del proveedor/datos en el Preview; la curaduría de catálogo queda fuera de este cambio y no se repitió desde este worktree.

## Validación local

- `node_modules/.bin/tsc --noEmit --incremental false`: exit 0.
- ESLint focal sobre `Header.tsx`, `PromotionBar.tsx`, `tests/h5-shell.spec.ts` y `tests/wishlist/views.spec.ts`: exit 0.
- `node_modules/.bin/playwright test --list tests/h5-shell.spec.ts --config playwright.f143-local.config.ts`: exit 0; detectó 5 tests. El config temporal, de un solo servidor Next en puerto 3219 con API apuntando a `127.0.0.1:1`, se eliminó tras la prueba.
- `git diff --check`: exit 0.
- La suite Playwright no ejecutó asserts ni generó capturas. En sandbox, Next falló con `listen EPERM 127.0.0.1:3219`. Con loopback permitido, el server falló antes de tests: no están instalados `@next/swc-linux-x64-gnu`, `@next/swc-linux-x64-musl`, `@next/swc-wasm-nodejs` ni `@next/swc-wasm-web`; error final `Failed to load SWC binary for linux/x64` al cargar `next.config.ts`.

Los checks de TS/ESLint/listado usaron un symlink temporal a `node_modules` del checkout FE existente (Next 16.4.1; el lockfile de esta rama declara 16.4.5), porque este worktree no tenía dependencias instaladas. El symlink fue eliminado; no se instalaron ni cambiaron paquetes. No se cambiaron dependencias, staging ni servicios. Se requieren revisión visual del resultado tras poder iniciar el runtime y confirmación de datos G6; no hay evidencia visual local desktop/mobile en este corte.
