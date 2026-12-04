# V-010 · Vacío y reintento con el proxy BFF · 4/12/2026

**Resultado `LAB/MOCK`: 4 de 4 casos aprobados.** Chrome 158.0.8127.36 contra el build de producción de Frontend `91450eb`, basado en `develop` `fe515e3`. La página `/checkout/direccion` usó el modo BFF y el proxy real de Next.js. El servicio HTTPS local respondió con fixtures y recibió la cookie opaca sintética en cada GET.

| Caso | Respuestas del servicio local | Resultado | Escritorio | Móvil |
| --- | --- | --- | --- | --- |
| Sin direcciones | `200`, `data: []` | La vista muestra el texto de vacío y permite guardar la primera dirección. | [Vacío](v010-desktop-vacio.png) | [Vacío](v010-mobile-vacio.png) |
| Error recuperable | `503 ADDRESS_SERVICE_UNAVAILABLE` → `200`, `data: []` | Aparece «Reintentar carga de direcciones», el botón emite un nuevo GET y la vista vuelve al estado vacío. | [Error](v010-desktop-error.png) · [Recuperación](v010-desktop-recuperado.png) | [Error](v010-mobile-error.png) · [Recuperación](v010-mobile-recuperado.png) |

La prueba observa `GET /api/v1/checkout/delivery-addresses` en el servicio local y valida la secuencia exacta de respuestas. El fixture no genera `X-Request-Id`. Los datos, respuestas y sesión son sintéticos. Para completar [FE #154](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/issues/154), falta comprobar los dos casos con sesión QA en el Preview BFF acordado, además de la revisión y fusión de [FE #180](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/pull/180).

## Reproducción

En un checkout aislado de Frontend con dependencias instaladas, copia `playwright.v010-lab.config.ts` a la raíz y `cierre-domingo-v010.local.spec.ts` a `tests/`. Usa Chrome instalado y los puertos locales 3322 y 3323.

```bash
NEXT_PUBLIC_CHECKOUT_MODE=bff CHECKOUT_MODE=bff NEXT_TELEMETRY_DISABLED=1 npm run build
qa_fixture_dir=$(mktemp -d)
mkdir -p "$qa_fixture_dir/capturas"
openssl req -x509 -nodes -newkey rsa:2048 -keyout "$qa_fixture_dir/key.pem" \
  -out "$qa_fixture_dir/cert.pem" -days 1 -subj '/CN=localhost' \
  -addext 'subjectAltName=IP:127.0.0.1'
NODE_EXTRA_CA_CERTS="$qa_fixture_dir/cert.pem" \
CIERRE_FIXTURE_TLS_KEY="$qa_fixture_dir/key.pem" \
CIERRE_EVIDENCE_DIR="$qa_fixture_dir/capturas" \
  npm exec -- playwright test --config playwright.v010-lab.config.ts
```
