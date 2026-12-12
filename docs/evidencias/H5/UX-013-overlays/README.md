# H5 · Overlays O-001 a O-010 · FE #153

Base de código: Catálogo H5 `073b3b0`; rama de entrega `feat/h5-153-overlays-pr`. Las capturas locales usan Chrome con datos y respuestas sintéticos en 1280 × 900 y 390 × 844. Esta evidencia cubre los estados observables de los overlays; no acredita proveedores reales ni aceptación visual independiente.

## Retest del 4/12/2026

**12 de 12 casos `MOCK` aprobados** en Chrome 158 con el merge de `develop` `fe515e3`. El retest inicial detectó un fixture anterior a las consultas de variantes y precio por SKU, además de un selector de la evaluación que se trababa en escritorio. Se actualizó el fixture de catálogo y se verificó la selección de «Regular» por teclado. La suite completa volvió a pasar con `npm exec -- playwright test --config playwright.h5-overlays.config.ts --timeout 60000`.

| Caso | Escritorio | Móvil |
| --- | --- | --- |
| O-005/O-010 · 409 de stock; se conserva el acceso a la ficha y se muestra el aviso | [Captura](retest-2026-12-04/desktop-o005-stock-rechazado.png) | [Captura](retest-2026-12-04/mobile-o005-stock-rechazado.png) |
| O-009/O-010 · 503 conserva borrador, reenvío controlado devuelve 201 | [Error](retest-2026-12-04/desktop-o009-error-con-borrador.png) · [Confirmación](retest-2026-12-04/desktop-o009-confirmacion.png) | [Error](retest-2026-12-04/mobile-o009-error-con-borrador.png) · [Confirmación](retest-2026-12-04/mobile-o009-confirmacion.png) |

El retest de capturas 12/12 es anterior a las decisiones de Jim. En la revisión del 6/12 Sebastián tomó nota de la evidencia de staging de O-004: quedó una sola orden `PAGADO` y el checkout volvió a Dirección sin restaurar ni reenviar el formulario. El head de esta actualización corrige los dos puntos visuales que Sebastián señaló; su reaceptación visual de este head sigue pendiente.

En esta actualización de #184, O-006 restaura la cantidad retirada con un único `POST` de carrito; no deja una unidad parcial si G6 rechaza la mutación. Si la respuesta es incierta, el reintento consulta primero el carrito y evita duplicar el alta. Antes de retirar la línea, FE resuelve la ficha por SKU con Catálogo; si no obtiene una ruta confiable, conserva el producto en el carrito y pide reintentar. Así, una respuesta de producto no disponible puede mostrar «Ya no está disponible» con el enlace a la ficha. Los fallos temporales de G6 conservan el reintento. El precio se compara con el valor vigente devuelto por el carrito tras la mutación y, si cambió —o el precio anterior no estaba disponible para comparar—, se muestra «Se restauró con el precio actual».

O-007 consume el contrato actualizado: `adjustments[]` describe únicamente cantidades reducidas/eliminadas y `priceChanges[]` comunica por separado el SKU, precio anterior y precio confirmado. El modal se abre solo cuando una línea baja de cantidad y lista solo esas líneas; los motivos `OUT_OF_STOCK`, `COMMERCE_POLICY` y `STOCK_LIMIT` tienen copy específico. El precio aparece en un aviso breve si no hay reducción y dentro del modal cuando coinciden ambos cambios. Una fusión sin ajustes ni cambios de precio muestra un aviso breve. El caso de agotamiento conserva la cantidad previa del titular si el SKU ya estaba en su carrito; si solo venía del carrito anónimo, se informa que no se añadió.

El contrato de Backend #529 ya se fusionó en `develop` (`8adfb978`), pero aún no está integrado en staging: el servicio Render `g1-marketplace-backend-staging` sigue desplegando desde `main` y el Live observado es `dff3886a`. La verificación MOCK y CI de FE no acreditan el contrato BFF en vivo. Falta confirmar un corte seguro de staging y recibir los fixtures de Andrés para los cuatro casos.

O-004 cierra el menú de cuenta y el drawer móvil al abrir la confirmación. El diálogo se monta en el `body`, fuera de `<details>` y del drawer, y el botón «Cerrar sesión» usa `--error-strong` para cumplir el contraste AA señalado en la revisión. Estas correcciones de código todavía requieren reaceptación visual independiente. Las capturas enlazadas al retest 12/12 corresponden a un corte anterior.

## Evidencia por overlay

| Overlay | Capturas o evidencia | Alcance demostrado |
| --- | --- | --- |
| O-001 · Filtros móvil | [PR FE #167, capturas de Catálogo](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/tree/feat/h5-145-catalogo/docs/evidencias/H5/UX-005-catalogo) | Apertura, cancelación, criterios y error de precio en escritorio/móvil. Esta entrega es la base de este PR. |
| O-002 · Visor de galería | [Escritorio](../../h3/f011-viewer-desktop.png) · [Móvil](../../h3/f011-viewer-mobile.png) | Diálogo con imagen, cierre por Escape y devolución del foco al invocador. |
| O-003 · Sesión vencida | [Escritorio](retest/desktop-o003-sesion-vencida.png) · [Móvil](retest/mobile-o003-sesion-vencida.png) | El 401 al guardar un favorito desde Catálogo abre el aviso y conserva la ruta de retorno; no repite la mutación. |
| O-004 · Cierre durante checkout | [Captura de checkout](../../H4/jim-segovia/capturas/logout-checkout.png) · [14 capturas de V-011–V-014](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/blob/49e81c89fc08251eba332da0a1fab6a8d509dcd6/docs/evidencias/H5/UX-014-checkout/README.md) | Decisión de Jim: durante `SUBMITTED`, la persona puede cerrar sesión; la orden permanece en servidor y aparece en Mis pedidos cuando Ventas la confirma. Sebastián tomó nota de una orden pagada en la corrida de staging y del retorno a Dirección sin restaurar ni reenviar el formulario. |
| O-005 · Producto agregado | [Conflicto de stock en escritorio](retest/desktop-o005-stock-rechazado.png) · [Móvil](retest/mobile-o005-stock-rechazado.png) | Un 409 explica el cambio y ofrece ver opciones; no anuncia un alta que el proveedor rechazó. |
| O-006 · Deshacer eliminación | [Carrito vacío, escritorio](desktop-o006-carrito-vacio-con-deshacer.png) · [Móvil](mobile-o006-carrito-vacio-con-deshacer.png) · [503 al quitar, escritorio](retest/desktop-o006-eliminacion-rechazada.png) · [204 al quitar, escritorio](retest/desktop-o006-eliminacion-confirmada.png) · [503 al quitar, móvil](retest/mobile-o006-eliminacion-rechazada.png) · [204 al quitar, móvil](retest/mobile-o006-eliminacion-confirmada.png) | Capturas históricas del fixture y del carrito. El 503 corresponde al DELETE de quitar la línea y la conserva; no es un 503 del POST de Deshacer. La simulación del POST de restauración aún no se ha ejecutado. |
| O-007 · Resultado de fusión | [Escritorio](desktop-o007-ajustes-fusion.png) · [Móvil](mobile-o007-ajustes-fusion.png) | Ajuste sintético con cantidades solicitada/confirmada, foco inicial, Escape y retorno del foco. No acredita fusión real. |
| O-008 · Resultado de reordenado | [QA y capturas escritorio/móvil](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/blob/test/h5-reordenado-evidencia/docs/evidencias/H5/UX-013-reordenado/README.md) | 503, reintento idempotente, resultado parcial y retorno del foco. La rama candidata tiene su ciclo de revisión pendiente. |
| O-009 · Evaluación postentrega | [Error 503 escritorio](retest/desktop-o009-error-con-borrador.png) · [201 escritorio](retest/desktop-o009-confirmacion.png) · [503 móvil](retest/mobile-o009-error-con-borrador.png) · [201 móvil](retest/mobile-o009-confirmacion.png) | El fixture conserva el borrador ante 503 y agradece tras 201. La ruta de QA no acredita elegibilidad ni activación desde pedidos. |
| O-010 · Feedback global | [O-005 / conflicto 409](retest/desktop-o005-stock-rechazado.png) · [O-006 / fallo 503](retest/desktop-o006-eliminacion-rechazada.png) · [O-009 / fallo 503](retest/desktop-o009-error-con-borrador.png) | Mensajes recuperables asociados a la acción y sin falso estado de éxito. |

## Matriz de decisiones de producto · 6/12/2026

Jim comunicó estas decisiones para [FE #153](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/issues/153). Las filas describen el comportamiento esperado para implementación y QA.

| Overlay | Caso | Comportamiento esperado |
| --- | --- | --- |
| O-006 · Deshacer | G6 confirma disponibilidad | Restaurar la cantidad completa al precio vigente de G6. Si cambió el precio, mostrar el aviso breve «Se restauró con el precio actual». G6 no informa cantidades de stock, por lo que no se restaura una cantidad parcial. |
| O-006 · Deshacer | G6 confirma que el producto está agotado | No restaurar. Mostrar «Ya no está disponible» con un enlace a la ficha. |
| O-006 · Deshacer | G6 no responde | No restaurar y mantener el botón «Deshacer» disponible para reintentar. |
| O-007 · Fusión de carritos | Se quita una línea o se reduce la cantidad | Mostrar el modal si el motivo es agotamiento, límite de unidades o tope de 99. Si además cambia un precio, el retiro o la reducción sigue requiriendo el modal. |
| O-007 · Fusión de carritos | Solo cambia el precio o la fusión termina sin ajustes | Mostrar un aviso breve sin abrir el modal. |
| O-009 · Evaluación | Pedido `ENTREGADO` en Mis pedidos | Mostrar la invitación en la lista (V-016) y en el detalle (V-017). |
| O-009 · Evaluación | Envío de la valoración | Pedir una valoración («buena», «regular» o «mala»). Para «mala», exigir al menos un motivo. El comentario es opcional y admite hasta 1000 caracteres. |
| O-009 · Evaluación | Se descarta la invitación | Ocultar la tarjeta en esa sesión y mostrarla de nuevo en la siguiente visita a Mis pedidos. Mantener el enlace «Evaluar» en el detalle hasta que se envíe la evaluación. El descarte no requiere un endpoint nuevo. |

## Avance de implementación de esta rama

| Caso | Avance FE | Pendiente para declararlo validado |
| --- | --- | --- |
| O-004 | Contraste AA del botón, cierre del dropdown/drawer y diálogo fuera de ambos; pruebas locales de estructura, foco, cierre y sesión conservada. Sebastián tomó nota del retest integrado de staging. | Revisión visual independiente del nuevo head. |
| O-006 | Alta atómica de la cantidad completa, precio vigente, resolución de ficha por SKU y reintento ante error temporal. Dos casos integrados ya pasaron: cantidad completa a precio estable y recuperación ante respuesta incierta sin duplicar. | Cambio de precio, SKU agotado y G6 sin respuesta requieren fixture/ventana de Andrés/G6; el intento anterior de simular 503 venció antes de ejecutarse. |
| O-007 | Consume `adjustments[]` y `priceChanges[]`; modal solo ante reducción/eliminación, con precios comunicados aparte o en el modal si coinciden. Pruebas unitarias/MOCK cubren precio aislado, combinado, cantidad cero y motivos. | #529 ya está fusionada en `develop`, pero Render staging sigue en `main`/`dff3886a`; faltan el SHA de staging y los cuatro fixtures de Andrés para prueba BFF integrada. |
| O-009 | Formulario validado para motivo obligatorio en «mala», máximo de 1000 caracteres incluido prefijo, catálogo vacío bloqueado y descarte solo en lista. | Falta conectar lista/detalle de Mis pedidos. #525 tiene CI y contrato en revisión; falta catálogo de Jim y QA autenticado autorizado con G5/G7. |

## Implementación y reproducción

- O-003 distingue un 401 real de la demo local, limita el enlace de retorno a una ruta interna y devuelve el foco al control que abrió el diálogo. El usuario debe volver a elegir la acción tras iniciar sesión.
- O-006 mantiene la línea si falla el DELETE y anuncia el retiro confirmado aun cuando el carrito queda vacío. El carrito de la base `develop` ofrece Deshacer después de confirmar el retiro.
- O-007 se comprueba con `CartOverlayFixtures`, que contiene sólo datos sintéticos. La ruta `/demo/h5/qa-carrito` sólo se sirve en desarrollo con `H5_CART_OVERLAY_QA=true`; el build de producción devuelve 404.
- Los casos de O-003, O-005, O-006 y O-009 simulan respuestas HTTP. O-001, O-002, O-004 y O-008 enlazan su evidencia propia para mantener separadas las entregas relacionadas.

Desde la raíz de Frontend, con Node y Chrome instalados:

```bash
npx playwright test -c playwright.h5-overlays.config.ts
```

La configuración ejecuta únicamente `ux-overlays-basic.spec.ts` y `ux-overlays.spec.ts`: O-006/O-007 en la ruta aislada, y O-003/O-005/O-006/O-009 con respuestas HTTP simuladas en ambos tamaños. No prueba identidad G7, restauración del carrito, elegibilidad de Ventas ni resultados de proveedores en despliegue.

## Dependencias revisadas

| Dependencia | Estado vigente | Consecuencia para FE #153 |
| --- | --- | --- |
| Dirección visual TASK-H5-UX-001 / DS-001 | Definición y frames disponibles; el revisor aún debe aceptar la presentación de esta entrega. | No bloquea los cambios de comportamiento implementados aquí. |
| O-001 / Catálogo | Implementado en la base `feat/h5-145-catalogo`; PR #167 continúa en revisión. | Este PR se apila sobre esa base y no modifica su rama. |
| O-004-OPEN-01/02 | Jim resolvió la política de producto durante `SUBMITTED` en el [comentario de #153](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/issues/153#issuecomment-7211249165). Sebastián tomó nota de la evidencia integrada de staging en la revisión de #184 del 6/12. | La política y el retest integrado están cubiertos; falta que Sebastián reacepte visualmente el head actualizado. |
| O-006-OPEN-01 | Jim definió precio vigente, cantidad completa si hay disponibilidad y tratamiento de agotado o G6 sin respuesta. `origin/develop` acepta `quantity` 1–99 y comprueba disponibilidad/cotización G6 antes de persistir en transacción. | La regla y el contrato están revisados; falta el retest integrado de G6/BFF en staging. Si Catálogo no resuelve la ficha, FE conserva la línea y no ofrece quitarla todavía. |
| O-006-OPEN-02/03 | Backend debe confirmar el camino de favoritos; UX/UI + QA deben validar duración y pausa accesible. | La captura no se declara aprobación de esos criterios. |
| O-007-OPEN-01/02/03 | Jim definió el modal para líneas eliminadas/reducidas y el aviso breve de precio/fusión limpia. El contrato `adjustments[]` + `priceChanges[]` ya está en Backend #529 y se fusionó a `develop`; FE lo consume. | Falta desplegar un SHA que incluya #529 en staging sin afectar producción, confirmar el SHA y ejecutar los cuatro fixtures de Andrés. |
| O-009-OPEN-01 | Ventas publicó elegibilidad `ENTREGADO` y mapeo; falta comprobar titularidad, 422 y duplicado en el corte integrado. | El retest usa respuestas simuladas y no afirma elegibilidad real. |
| O-009-OPEN-02/03/04 | Jim definió valoración, motivo obligatorio para «mala», comentario, descarte y superficies V-016/V-017. FE ya endureció las validaciones del formulario en esta rama. | Política y formulario están cubiertos; falta que Jim apruebe el catálogo de motivos, que Diego alinee #525 y que lista/detalle se conecten con la invitación real desde Mis pedidos. |

Las especificaciones O-004, O-006, O-007 y O-009 no se cambiaron. Las decisiones de Jim quedan registradas en esta matriz y los puntos de trabajo pendientes también se siguen en [SPECS](https://github.com/Taller-SW-Web/G1-Marketplace-SPECS/tree/main/SPECS/ui/overlays). Antes de cerrar #153 siguen pendientes la reaceptación visual de O-004 y los retests integrados de O-006/O-007/O-009.
