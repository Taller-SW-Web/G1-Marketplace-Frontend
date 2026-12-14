# Fixtures aislados para la ventana G6 (MOCK)

Estos dos escenarios separan las operaciones por producto para que una prueba no contamine la otra:

- `nike-pitch.json` — F-012 precio y F-014 disponibilidad con `NIK-PITCH-05`.
- `adidas-shorts.json` — F-015 recomendaciones y F-024 beneficios con `ADI-ENT22-AZU-M`.

El caso F-015 del plan G6 usa el producto `abab3400-46eb-58f7-78d5-8204418b60d9` documentado por G6; este fixture usa el producto adidas `32a4172c-81b2-b643-1d0f-ae66f627f2ef` para no mezclar escenarios. La lista de candidatos de ese producto se confirma en la ventana.

Reglas de uso:

- Son datos **MOCK** y describen las respuestas esperadas confirmadas por G6; no son llamadas ejecutadas.
- No se preparan pedidos, no se reserva stock y no se consume ningún cupón.
- Cada solicitud real de la ventana debe llevar un `X-Correlation-Id` nuevo y registrar hora Lima, método/ruta, status y resultado.
- No se guardan JWT, secretos ni datos personales.
- Las pruebas locales del frontend siguen siendo MOCK hasta completar la ventana del 1 o 3 de diciembre de 2026.
