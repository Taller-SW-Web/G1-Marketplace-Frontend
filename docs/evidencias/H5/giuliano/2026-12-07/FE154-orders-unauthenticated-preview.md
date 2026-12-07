# FE #154 · acceso anónimo a Mis pedidos

Corte local: 2026-12-07. Worktree: `/tmp/g1-fe154-anonymous-orders-20261207`, branch `fix/h5-154-orders-anonymous-auth`, base local `origin/develop` `187d0c152371c36744e2990b23d47154c64d517a`. Fix local: `608a65c`.

## Observación del Preview

La observación QA entregada para este cambio corresponde a la rama `qa/c001-staging`, commit `46ae7bcfc3e63b40e71e30d171027abf30c30f0f`. El listado Vercel de solo lectura devolvió dos deployments `READY` de ese mismo commit:

- [`g1-marketplace-frontend-nn9ixp1im-andres-projects-3859b690.vercel.app/mis-pedidos`](https://g1-marketplace-frontend-nn9ixp1im-andres-projects-3859b690.vercel.app/mis-pedidos), deployment `dpl_3qK7zdWzUkKfUbwH2EHyFvuLU8H5`.
- [`g1-marketplace-frontend-7a0kver4e-andres-projects-3859b690.vercel.app/mis-pedidos`](https://g1-marketplace-frontend-7a0kver4e-andres-projects-3859b690.vercel.app/mis-pedidos), deployment `dpl_9Egyb5uDEeEW2v1Kor2KjcVz6KrZ`.

La observación original no incluyó ID del deployment ni `X-Request-ID`; no se atribuye el request a uno de esos dos hosts ni se inventa un ID.

Según la observación reportada, una visita anónima a `/mis-pedidos` hizo `GET /api/orders/me` y recibió HTTP `401` con cuerpo `{"error":{"code":"UNAUTHENTICATED"}}`. La vista mostraba el título «Tu sesión venció» y solo «Reintentar». Como la visita era anónima, el copy de sesión vencida no describe el estado observado: no había una sesión previa que hubiese vencido.

## Retest del Preview con el cambio

El deployment Vercel `READY` [del commit `60cc876`](https://g1-marketplace-frontend-39rjrs189-andres-projects-3859b690.vercel.app/mis-pedidos) corresponde a esta rama y contiene el cambio de interfaz. En `/mis-pedidos`, `GET /api/orders/me?page=0&pageSize=10` respondió HTTP `401`. En escritorio y móvil, la vista mostró «Inicia sesión para consultar tus pedidos», el enlace «Iniciar sesión» a `/login?returnTo=%2Fmis-pedidos` y no mostró «Reintentar».

El registro de este retest conserva el status HTTP y el resultado visible; no conserva cuerpo de respuesta ni `X-Request-ID`. No se incluyó el link temporal de acceso al deployment en este informe.

## Cambio local

Para `UNAUTHENTICATED`, el historial ahora presenta «Inicia sesión para consultar tus pedidos» y la acción «Iniciar sesión» enlaza a `/login?returnTo=%2Fmis-pedidos`. El reintento queda disponible para otros errores, incluidos los recuperables como `ORDERS_UNAVAILABLE`.

La prueba focal modela el cuerpo anidado observado y verifica HTTP 401, copy neutral, destino de login, ausencia de `Reintentar` y una sola solicitud. El caso 503 mantiene el botón de reintento y verifica que una segunda solicitud exitosa recupere el historial.

## Verificación local

- Ejecución local registrada al preparar el cambio: `NODE_PATH=/tmp/g1-f144-native.Xzss7w/node_modules node_modules/.bin/vitest run tests/components/orders-history.test.tsx`, 1 archivo y 16 tests PASS.
- En la revalidación de este checkout, `node_modules/.bin/tsc --noEmit --incremental false`, `node_modules/.bin/eslint src/features/orders/OrdersHistory.tsx tests/components/orders-history.test.tsx` y `git diff --check` terminaron con exit 0.
- La reejecución de `node_modules/.bin/vitest run tests/components/orders-history.test.tsx` no llegó a descubrir tests: Vitest falló al iniciar porque este entorno no tiene un binding de Rolldown compatible. El workflow de GitHub Actions para el SHA `60cc876` sí completó `Build, Compile y Test` y `1. Lint, Typecheck y Unitarias` con `success`, junto con los checks `web`, `performance` y `e2e-cart-checkout` ([run 47768968840](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/actions/runs/47768968840)).

La ejecución previa exitosa de Vitest usó el binding Rolldown Linux ya disponible en la caché local, expuesto temporalmente mediante `NODE_PATH`; el worktree usó un symlink temporal a las dependencias existentes del checkout principal. No se cambiaron manifests ni lockfile y se retiró ese symlink al terminar dicha ejecución.

## Límites

La prueba focal local usa un mock; el retest de Preview confirma el status HTTP y la UI, pero este registro no conserva el cuerpo ni un `X-Request-ID`. Este cambio cubre el estado anónimo 401 de V-015 (`/mis-pedidos`); no cierra la matriz de 17 vistas de FE #154 ni sus demás gates de integración y aceptación del corte publicado.
