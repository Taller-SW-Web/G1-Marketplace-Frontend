# F-015 · Verificación del frontend (MOCK)

- **Fecha y hora:** 29/11/2026, 18:02 (America/Lima)
- **Etiqueta:** MOCK · pruebas locales con respuestas de `fetch` simuladas; sin llamada a G6 ni a producción.
- **Request ID de evidencia:** `MOCK-F015-20261129-180223` (identificador local del run; no corresponde a una petición HTTP real).
- **Comando:** `npm run test:components -- tests/components/product-recommendations.test.tsx`
- **Resultado:** 1 archivo y 5 pruebas aprobadas; `npm run typecheck` también terminó correctamente.
- **Casos:** carga y omisión de la región; enlace, texto alternativo y precio opcional; consumo de la ruta BFF; degradación de respuestas inválidas, duplicados, producto origen y fallos de red; rechazo de slug inválido antes de llamar al BFF.
- **Alcance pendiente:** el backend aún devuelve `UNCONFIGURED` en modo REAL. Esta evidencia no acredita conexión, permiso, respuesta ni confirmación de G6.
