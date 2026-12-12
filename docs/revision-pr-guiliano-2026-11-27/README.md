# Revisión de PR de Giuliano — 27/11/2026

Repositorio: [Taller-SW-Web/G1-Marketplace-Frontend](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend)

Revisor: Codex. Se revisaron todos los PR abiertos que GitHub devolvió para `GiulianoMaPe` en este repositorio: diffs, metadatos, dependencias/apilamiento, discusiones y checks disponibles. No se ejecutaron pruebas localmente; los resultados de CI se consultaron en GitHub.

## Dictamen

| PR | Tema | Dictamen técnico | Checks consultados | Observaciones / pendientes |
| --- | --- | --- | --- | --- |
| [#135](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/pull/135) | Runner REAL y seguridad de catálogo | Aprobar código | Build/Compile/Test, E2E de carrito, web y `verify` H4: éxito. Versionado, deploy e imagen: omitidos por evento PR. | GitHub marca la rama como no mergeable; resolver el conflicto con `develop`. La prueba REAL documentada es un corte puntual y no acredita disponibilidad continua ni precio. |
| [#163](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/pull/163) | Lighthouse móvil | Aprobar | Build/Compile/Test, performance Lighthouse, lint/typecheck/unitarias, availability, web y E2E: éxito. | LCP de catálogo e inicio excedió 2,5 s en las mediciones descritas, pero ese umbral está configurado como aviso. CLS y accesibilidad/buenas prácticas son los gates configurados. |
| [#164](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/pull/164) | Shell global | Aprobar código | Build/Compile/Test, lint/typecheck/unitarias, web y E2E: éxito. | GitHub marca la rama como no mergeable; resolver el conflicto con `develop`. La validación del corte desplegado continúa pendiente según la descripción. |
| [#166](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/pull/166) | Inicio V-005 | Aprobar código | Build/Compile/Test, lint/typecheck/unitarias y availability: éxito. | Está apilado sobre #164. La comprobación de UI usa fixtures; el ranking REAL de más vendidos con G5 y la validación en staging siguen pendientes. |
| [#167](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/pull/167) | Catálogo V-006 | Aprobar código | Build/Compile/Test, lint/typecheck/unitarias y el check actual de availability: éxito. Un intento anterior de availability quedó cancelado. | Está apilado sobre #166. La descripción mantiene pendiente la validación en staging con G6. |
| [#180](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/pull/180) | Recuperación de estado de checkout | Aprobar | Build/Compile/Test, E2E de carrito/checkout, web y lint/typecheck/unitarias: éxito. | El pago confirmado del recorrido es un fixture. El cambio limpia el mensaje de error antes de mostrar el estado verificado y la prueba cubre recuperación sólo con GET. |
| [#184](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/pull/184) | Overlays de carrito y autenticación | No aprobar todavía | El HEAD `517ed04` no tenía checks reportados al momento de la revisión. | La evidencia de navegador usa respuestas sintéticas. Faltan checks sobre el HEAD actual; la propia PR también lista decisiones O-004/O-006/O-007/O-009 y validaciones con proveedores reales pendientes. |

## Hallazgos de código

No encontré defectos de código bloqueantes en los seis PR que dictaminé para aprobación técnica. La aprobación de código no cierra los pendientes de producto, staging o integración REAL indicados en la tabla.

Para #163, los valores de LCP descritos en la PR generan avisos y no bloqueos según `lighthouserc.cjs`; los checks Lighthouse terminaron con éxito. Para #167, la disponibilidad tiene un intento cancelado y un resultado posterior exitoso en el HEAD revisado.

## Estado de publicación de reviews en GitHub

Se intentó publicar un review en cada PR: `APPROVE` en #135, #163, #164, #166, #167 y #180; `COMMENT` en #184. GitHub rechazó las siete acciones con HTTP 403: `Resource not accessible by integration`. Por esa limitación, los dictámenes anteriores quedan documentados localmente y **no aparecen como reviews enviados en GitHub**. No se publicaron comentarios alternativos.

## Alcance de la revisión

- Estado observado: PR abiertos al 27/11/2026.
- Autor: `GiulianoMaPe` (Giuliano Macchiavello).
- Se revisaron metadatos, diffs de código, documentación y pruebas, dependencias entre PR, reviews/hilos existentes y checks.
- No se aprobaron merges ni se modificaron ramas, archivos de los PR o issues.
