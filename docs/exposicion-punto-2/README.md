# Punto 2 — Pruebas unitarias e integración

Guía de contenido, guion y dirección visual para una presentación de **4 diapositivas**. El corte reúne evidencia de los repositorios **G1-Marketplace-Frontend**, **G1-Marketplace-Backend** y **G1-Marketplace-SPECS**. La recomendación del PO está en el [informe agregado por Backend PR #435](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/blob/e906e064462ae2520f2b95f737537f905d787f3f/docs/evidencias/H5/informe-po-392-27nov.md): **GO condicionado**, con límites explícitos.

> **Idea para toda la exposición:** decir qué se probó, contra qué sistema y qué evidencia lo respalda. REAL, MOCK y LAB son alcances distintos y deben verse distintos en la diapositiva.

## Dirección visual común

- **Formato:** panorámico 16:9, una idea principal por diapositiva, texto breve y cifras grandes. El detalle queda en este README y en los enlaces de evidencia.
- **Paleta por estado:** verde = REAL aprobado; azul = CI/LOCAL reproducible; ámbar = parcial o condicionado; gris = MOCK/LAB; rojo = fallo/bloqueo observado. No usar verde para resultados MOCK o LAB.
- **Leyenda persistente en el pie:** `REAL` · `MOCK` · `LAB LOCAL` · `PENDIENTE`. Añadir fecha, zona horaria y fuente debajo de cada evidencia: **26–27 nov 2026 · Lima (UTC−5)**.
- **Trazabilidad visual:** poner ID de caso/issue pequeño junto al dato (`INT-01`, `BE #402`, etc.) y un QR/enlace corto al informe; no llenar la pantalla con URLs largas.
- **Privacidad:** mostrar IDs de pedido y respuestas HTTP autorizados para la presentación; nunca tokens, secretos, correos personales ni bodies con PII.

## Diapositiva 1 — Qué pidió el profesor y cómo lo cubrimos

### Qué debe verse

Encabezado: **“De la evidencia mínima a la cobertura trazable”**. Presentar primero el mínimo del profesor y después los resultados trazables. El gráfico resume el estado real de la evidencia; no es un porcentaje de cumplimiento.

```mermaid
flowchart LR
  subgraph P[Pedido del profesor]
    MIN["Mínimo: integración positiva y negativa"]
    META["Meta ampliada: matriz, cobertura, contratos, CI, REAL, E2E y go/no-go"]
  end
  subgraph R[BE #392 · 15 casos seleccionados]
    F["5 funcionales<br/>MOCK / LOCAL"]
    I["5 integración<br/>REAL reportada"]
    Q["5 performance<br/>LAB LOCAL"]
  end
  M["Matriz #354<br/>F-001 a F-040<br/>operación × caso"]
  C["Soporte automatizado<br/>unitarias · contratos · CI"]
  E["E2E<br/>parcial"]
  MIN --> R
  META --> M
  META --> C
  META --> E
  classDef real fill:#dcfce7,stroke:#15803d,color:#14532d
  classDef local fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
  classDef lab fill:#f3f4f6,stroke:#6b7280,color:#111827
  classDef partial fill:#fef3c7,stroke:#d97706,color:#78350f
  class I real
  class F,C local
  class Q lab
  class E partial
```
### Contenido recomendado

| Requisito | Evidencia visible | Etiqueta que debe acompañarlo |
|---|---|---|
| Mínimo del profesor | Casos positivos y negativos de integración | Enseñar ejemplos concretos en la diapositiva 2 |
| 5 casos funcionales | `FUNC-01` catálogo/inicio; `FUNC-02` detalle; `FUNC-03` precio/oferta; `FUNC-04` disponibilidad; `FUNC-05` carrito | **MOCK/LOCAL**. Fixtures o dobles, no proveedores desplegados |
| 5 casos de integración | `INT-01` Seguridad BFF; `INT-02` compra Ventas; `INT-03` evento G7; `INT-04` webhook de Despacho; `INT-05` deduplicación de correo | **REAL reportado**, cada caso con su límite |
| 5 casos de performance | `PERF-01` catálogo; `PERF-02` carrito idempotente; `PERF-03` estrés; `PERF-04` spike; `PERF-05` soak | **LAB LOCAL** con terceros simulados |
| Matriz completa | Backend #291/#299: módulos G6, G7, G5 y G2; operación × positivo, vacío, 4xx, timeout, 5xx, duplicado y auth, cuando aplique | La matriz fija estados `LOCAL`, `PIN`, `BLOCKED`, `NOT-COVERED`; no significa que todo sea REAL |
| Unitarias con cobertura | Frontend PR #174 publica reportes Vitest de componentes y servidor en CI | Hay porcentajes por SHA, pero el informe H5 advierte que falta revisar `coverage.include`; **no presentar los porcentajes como cobertura consolidada** |
| Contract tests | Snapshots OpenAPI y pruebas con Prism/dobles locales para G6/G7/Ventas | **MOCK/LOCAL**; no acreditan contratos ejecutados contra proveedores desplegados |
| Informe go/no-go | BE #392: tabla de 15 casos trazables más riesgos y recomendación del PO | **GO condicionado**, no GO absoluto |



### Guion oral

> “El mínimo era mostrar pruebas de integración positivas y negativas. Como meta ampliada, organizamos las pruebas por módulo, operación y caso, y sumamos unitarias, contratos, CI con base aislada, integraciones reales, E2E y performance.
>
> En el informe BE #392 seleccionamos 15 casos: cinco funcionales, cinco de integración y cinco de performance. La matriz #354 da una vista más amplia, de F-001 a F-040, pero incluye filas locales, fijadas a contrato, bloqueadas o no cubiertas. No todas son integraciones reales. Los funcionales seleccionados usan fixtures/dobles; los de performance son de laboratorio local. También hay reporte de cobertura en CI, aunque no mostramos un porcentaje total hasta corregir el alcance de medición.”
### Nota de evidencia

Los 15 casos están en [`392-casos-15.md`](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/blob/develop/docs/evidencias/H5/392-casos-15.md). La matriz F-001…F-040 está en [Backend PR #354, fusionado en `main`](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/blob/main/docs/evidencias/H5/MATRICES-TASK-H5-291-299.md). Para G2, G5, G6 y G7, la matriz no convierte filas `LOCAL`, `PIN` o `BLOCKED` en integraciones reales.

## Diapositiva 2 — Pruebas de Integración

### Qué debe verse

El dibujo debe dejar claro quién llama a quién. Flecha continua = petición REAL documentada; etiqueta MOCK = paso simulado. Mantener el conteo de cada corrida separado.

```mermaid
flowchart LR
  G7["G7 Seguridad"]
  BFF["G1 · BFF desplegado"]
  G5["G5 Ventas"]
  G6["G6 Catálogo / APIM"]
  D["Receptor de webhook"]
  Q["Fixture MOCK<br/>cotización / revalidación"]
  G7 -->|"login/token/dirección · REAL"| BFF
  BFF -->|"crear pedido · 202"| G5
  G5 -->|"lectura PAGADO · replay mismo pedido"| BFF
  G5 -->|"7 eventos · 5 DESPACHADO / 2 ENTREGADO"| D
  BFF -->|"catálogo · 200 observado; hubo errores upstream"| G6
  BFF -.->|"cotización y revalidación · MOCK"| Q
  R1["G7/BFF ronda 1<br/>19/19 · no incluye MFA"]
  R2["G7/BFF ronda separada<br/>24/30 autorizadas · 0 fallos<br/>incluye MFA/OTP"]
  R1 -. evidencia .-> BFF
  R2 -. evidencia separada .-> BFF
  classDef real fill:#dcfce7,stroke:#15803d,color:#14532d
  classDef mock fill:#f3f4f6,stroke:#6b7280,color:#111827
  classDef partial fill:#fef3c7,stroke:#d97706,color:#78350f
  class G7,BFF,G5,D,R1,R2 real
  class Q mock
  class G6 partial
```

> En la diapositiva final, evita conectar los siete eventos de Despacho con `PED-2026-00092`: los eventos son de otros pedidos. Tampoco presentes la cotización como real.
### Datos que se muestran en las tarjetas

| Módulo | Cifra y evidencia | Límite que debe quedar visible |
|---|---|---|
| **G7 Seguridad → BFF** | Ronda de cuenta A del 26/11: **19/19 OK, 0 fallos, 0 respuestas 429**. Un informe separado registra una tercera ronda: **24/30 solicitudes autorizadas por G7, 0 fallos y sin 429**, con rama MFA/OTP incluida. | La ronda 19/19 omitió alta y MFA; no atribuir MFA a ese conteo. La tercera ronda incluye registro, login con y sin MFA, OTP, logout, refresh y direcciones, pero es evidencia separada y sigue siendo **vía BFF**, no llamada directa a G7. |
| **G5 Ventas ← BFF** | Compra REAL `PED-2026-00092`, producto `PROD-101`, **S/ 139,90**. POST de checkout respondió 202; lectura posterior mostró `PAGADO`; GET de historial y detalle dieron 200; replay con la misma clave devolvió el mismo pedido, sin duplicado. | Cotización y revalidación de stock fueron MOCK. `DESPACHADO` y `ENTREGADO` de este pedido estaban pendientes en el corte del informe de pruebas. No unir este pedido con eventos de Despacho de otros pedidos. |
| **Despacho / webhook** | **7 `eventId` únicos**, cinco `DESPACHADO` y dos `ENTREGADO`; token ausente/incorrecto rechazado con **401**. Evidencia del 26/11. | Son otros pedidos (90001, 90003, 90005 y 90006), **no** `PED-2026-00092`. Los siete eventos prueban el receptor/webhook en ese alcance; no prueban la entrega del pedido 00092. |
| **G6 Productos / Catálogo** | El paquete del PO registra catálogo REAL por APIM; inicio, filtros y listado dieron 200 en una comprobación. Después de corregir el flujo client-credentials/JWT de G7, Seguridad confirmó un 200. | Hubo primero errores 403/503 durante la migración al APIM y un episodio posterior de `PROVIDER_INVALID_RESPONSE` 503 con causa aguas arriba no determinada. No afirmar que la ruta técnica sigue rechazada como estado final sin contrastar la hora: el PR #435 ya documenta recuperación/200 posteriores. |
| **G7 eventos / RabbitMQ** | Caso `INT-03`: `usuario.creado` leído de `marketplace.usuarios` y cotejado con outbox; recuperación de seis mensajes desde DLQ fue manual y se reportó un evento nuevo consumido automáticamente. | No demuestra redelivery automática ni backoff del broker compartido. Esto no es el mismo ensayo que la autenticación G7 19/19. |
| **Correo C-002** | Caso `INT-05`: replay del evento de `PED-2026-90001` marcado `duplicate:true`; se reportó un solo correo recibido. | No prueba Gmail/Outlook en despliegue ni corresponde a `PED-2026-00092`. |



### Recuadro pequeño “REAL significa”

**REAL:** la petición alcanzó un módulo desplegado y hay evidencia de respuesta o efecto persistido. **REAL reportado** indica que el equipo adjuntó el resultado, aunque esta preparación no repitió la transacción. Una prueba REAL puntual no promete disponibilidad continua.

### Guion oral

> “Para decir que una integración fue REAL, mostramos que la petición llegó al servicio desplegado y que hay respuesta o efecto confirmado en ese sistema. Con Seguridad, una ronda por el BFF dio 19 de 19, sin fallos ni 429; esa ronda no incluyó MFA. Otra ronda separada sí cubrió MFA y OTP: el desafío y la verificación respondieron 200 y la sesión se emitió solo después de validar el código.
>
> Con Ventas, el pedido `PED-2026-00092` se creó desde el BFF, luego se confirmó como PAGADO y el replay devolvió el mismo pedido sin duplicarlo. La cotización y la revalidación de stock fueron MOCK. En Despacho se persistieron siete eventos y un token inválido recibió 401; esos eventos corresponden a otros pedidos, no al 00092. En Catálogo se observaron respuestas 200 después del cambio a APIM/JWT, además de errores de proveedor que mantenemos como límite.”
## Diapositiva 3 — Integración continua y base de datos aislada

### Qué debe verse

Usar dos carriles separados para no sugerir que el 9/9 de #402 es el resultado del job CI. El carril de abajo representa el gate automatizado; el de arriba, la repetición de checkout con la base efímera.

```mermaid
flowchart TB
  subgraph LOCAL[BE #402 · prueba checkout con PostgreSQL 16 desechable]
    T402["checkout-orders.integration-spec.ts"] --> DB1["PostgreSQL 16 efímero"]
    DB1 --> SALES1["Ventas = doble MOCK"]
    SALES1 --> R402["9/9 · ID externo · consulta · replay idempotente"]
  end
  subgraph CI[BE #383 / #297 · gate de CI]
    PR["Pull request / GitHub Actions"] --> PG["PostgreSQL 16 efímero"]
    PG --> MIG["Migraciones desde cero"]
    MIG --> HTTP["Dobles HTTP deterministas<br/>timeout · 5xx · duplicados"]
    HTTP --> RCI["6/6 suites · 51/51 pruebas"]
  end
  R402 -. "mismo dominio de pruebas; resultado distinto" .-> RCI
  classDef success fill:#dcfce7,stroke:#15803d,color:#14532d
  classDef isolated fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
  classDef mock fill:#f3f4f6,stroke:#6b7280,color:#111827
  class R402,RCI success
  class DB1,PG,MIG isolated
  class SALES1,HTTP mock
```

A pie del gráfico, poner cinco chips de escenario: **positivo · vacío · 4xx · timeout · 5xx**. Aclarar en una línea: “9/9 usa Ventas MOCK; no es una compra REAL”.
**Pipeline concreto para proyectar:** [run CI #45940874364](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/actions/runs/45940874364) · [job “2. Integración (PostgreSQL 16)”](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/actions/runs/45940874364/job/140314869858). El job aparece **success**; en la captura muestra estos pasos verdes: inicializar contenedores, preparar PostgreSQL desechable y Prisma, y ejecutar pruebas de integración/contratos. La issue #297 registra el resultado agregado: **6/6 suites y 51/51 pruebas**.

> Para la diapositiva, usa una captura del run con el job **“2. Integración (PostgreSQL 16)”** expandido. Evita mostrar solo la lista general de checks: el job expandido enseña que la base y las pruebas sí corrieron.
### Datos y etiquetas

- **BE #402:** la suite `test/checkout-orders.integration-spec.ts` obtuvo **9/9** sobre PostgreSQL 16 desechable. Comprueba persistir el ID externo, consultar por ese ID, recuperar con la misma clave y evitar repetir el POST tras conocer el ID.
- **Frontera de #402:** Ventas usa un doble/mock. Es prueba de persistencia y recuperación de checkout, **no** compra REAL contra Ventas.
- **CI BE #383 / #297:** job `integration-postgres-ci`; levanta PostgreSQL 16, ejecuta migraciones desde cero y `npm run test:integration:ci`. La suite integrada usa dobles HTTP deterministas para timeout, 5xx y duplicados. El corte reportado pasó **6/6 suites y 51/51 pruebas**.
- **Cinco situaciones a nombrar:** positivo; vacío; respuesta 4xx; timeout; respuesta 5xx. Los fallos del proveedor se generan con dobles para ser repetibles.
- **Unitarias FE #174:** CI genera artefacto de cobertura para componentes y servidor. Los resultados del PR fueron 71.67% líneas/64.46% ramas en componentes y 83.64% líneas/73.60% ramas en servidor, pero la documentación de consolidación advierte que `coverage.include` no está definido correctamente en `vitest.server.config.mts`. **No usar estos porcentajes como cifra oficial de cobertura general**; mostrar “reporte publicado; alcance de medición por corregir”.
- **Contratos:** snapshots OpenAPI/Prism y servidores sintéticos ayudan a validar formato y mapeos. Marcar `MOCK/LOCAL`; no son una llamada real a G6/G7/Ventas.



### Guion oral

> “Aquí se ve el pipeline de integración de GitHub Actions, run #45940874364. El job ‘2. Integración (PostgreSQL 16)’ terminó en verde: inicializó los contenedores, preparó la base desechable, aplicó el esquema y corrió las pruebas de integración y contratos. BE #297 resume el corte en seis suites y 51 de 51 pruebas.
>
> Aparte, BE #402 registra 9 de 9 en la suite de checkout sobre PostgreSQL desechable. Ese resultado usa Ventas simulada: prueba persistencia y recuperación idempotente, no una compra REAL contra Ventas. Por eso mostramos el run del pipeline y dejamos claramente separado el alcance del mock.”
## Diapositiva 4 — Resultados, limitaciones y recomendación GO/NO-GO

### Qué debe verse

Mostrar una tarjeta grande de decisión al centro y separar evidencia favorable de límites. No usar un medidor porcentual de “avance”: el dictamen del PO es condicionado, no una puntuación.

```mermaid
flowchart LR
  subgraph EV[Respaldado por evidencia]
    CASES["15 casos trazables<br/>5 + 5 + 5"]
    REAL["Integraciones REAL<br/>con alcance declarado"]
    CI["CI / PostgreSQL<br/>dobles deterministas"]
  end
  GO["GO CONDICIONADO<br/>PO · 27/11/2026"]
  subgraph LIM[Límites que siguen visibles]
    E2E["E2E REAL completo<br/>no acreditado"]
    CHECK["Checkout automatizado<br/>MOCK"]
    PERF["Performance<br/>LAB LOCAL"]
    G6["G6: errores upstream<br/>causa parcial/desconocida"]
  end
  CASES --> GO
  REAL --> GO
  CI --> GO
  GO --> E2E
  GO --> CHECK
  GO --> PERF
  GO --> G6
  classDef decision fill:#fef3c7,stroke:#d97706,color:#78350f,stroke-width:3px
  classDef evidence fill:#dcfce7,stroke:#15803d,color:#14532d
  classDef risk fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
  classDef partial fill:#fef3c7,stroke:#d97706,color:#78350f
  classDef lab fill:#f3f4f6,stroke:#6b7280,color:#111827
  class GO decision
  class CASES,REAL,CI evidence
  class E2E risk
  class CHECK,PERF lab
  class G6 partial
```

Debajo, usar una sola frase: **“Avanzar solo con los flujos respaldados; no presentar pendientes como aprobados.”**
### Decisión y límites para mostrar

- La recomendación final incorporada en **Backend PR #435** es **GO condicionado**, con aprobación formal del PO registrada el 27/11. No presentarla como GO irrestricto ni decir que todas las metas del “200%” están completas.
- El informe consolida **15 casos**: 5 funcionales MOCK/LOCAL, 5 integraciones REAL reportadas y 5 de performance LAB LOCAL. No representa por sí solo las 40 funcionalidades de la matriz ni que todo se corriera en una sola ejecución.
- Performance: cinco escenarios k6 en Docker local con G5/G6/G7 simulados. `PERF-01` catálogo: p95 3,68 ms; `PERF-02` carrito idempotente: p95 18,15 ms; `PERF-03` estrés: quiebre a 800 VUs, p95 524,16 ms y 3,54% errores, luego recuperación p95 1,84 ms/0%; `PERF-04` spike 200 VUs: p95 24,94 ms y recuperación 1,87 ms; `PERF-05` soak 5 min: 14.830 solicitudes, p95 2,98 ms, 0% errores. Son cifras **LAB LOCAL**, no SLO de producción.
- E2E Frontend #138: dos escenarios Playwright locales con fixtures (éxito y error); el intento contra Vercel se detuvo en 401 y no creó pedido. La evidencia es parcial; no decir “E2E REAL punta a punta aprobado”.
- Checkout/compra es MOCK en la suite automatizada. El pedido `PED-2026-00092` sí es una compra REAL reportada por el BFF, pero eso no convierte sus cotizaciones/revalidaciones en reales.
- En el paquete del PO, el pedido `PED-2026-90013` es otra evidencia: cadena real hasta `ENTREGADO`, reintento controlado de webhook `503 → 200` con un `eventId` y una fila. **No confundirlo con el `00092`** del caso de compra.
- Otros límites del informe PO: CSAT requirió sembrar manualmente la fila `post_delivery_prompts`; el primer POST se guardó en Ventas aunque el BFF agotó su timeout y respondió 503; el replay fue rechazado con 409. Correos Gmail/Outlook y algunas pruebas de timeout/catálogo permanecen pendientes o parciales.
- SAST/DAST: el informe enlaza resultados y SHA, pero el DAST fue contra un target local y reportó alertas que requieren triage. No usar “seguro” como conclusión general.


### Guion oral

> “La recomendación del PO es GO condicionado. El informe reúne 15 casos trazables y respalda flujos reales puntuales, pero no declara que todas las metas estén completas.
>
> El E2E de Frontend #138 tiene dos escenarios locales con fixtures; el intento REAL en Vercel terminó en 401 y no creó un pedido. Los cinco casos de performance se ejecutaron en un laboratorio local con terceros simulados. El checkout automatizado es MOCK, aunque exista una compra real reportada por el BFF.
>
> También mantenemos separados los pedidos: `PED-2026-00092` es la compra confirmada como PAGADO; `PED-2026-90013` es otro caso que llegó a ENTREGADO tras un reintento controlado del webhook 503→200. La recomendación es avanzar con el alcance respaldado y dejar los pendientes visibles.”
### Qué significa “REAL” aquí

`REAL` responde: **¿se llamó al módulo desplegado y se observó el resultado allí?** Si sí, se cita la operación, fecha, ambiente y evidencia. `MOCK` usa fixtures/dobles en lugar del proveedor real. `LAB LOCAL` mide en entorno controlado; puede reproducir carga, pero no representa producción. `REAL reportado` es evidencia compartida por el equipo y no implica que esta presentación haya repetido la transacción.

## Tabla breve de afirmaciones seguras

| Se puede decir | No decir |
|---|---|
| “La compra `PED-2026-00092` se confirmó como PAGADO en Ventas y el replay no creó duplicado.” | “La suite CI de checkout compró realmente en Ventas.” |
| “La ronda G7 por el BFF tuvo 19/19, sin fallos ni 429.” | “Se validaron MFA y todos los flujos G7 con esos 19 casos.” |
| “Siete eventos de Despacho se persistieron; el token inválido dio 401.” | “Esos siete eventos corresponden al pedido 00092.” |
| “La suite #402 pasó 9/9 en PostgreSQL 16 desechable con Ventas simulada; #383 lleva integración con DB a CI.” | “9/9 prueba integración real con Ventas.” |
| “La recomendación final es GO condicionado.” | “Todo el hito, el E2E y las metas de cobertura/performance están completos.” |
| “G6 tuvo respuestas 200 en catálogo tras el cambio a APIM/JWT; hubo incidentes de proveedor que se documentan.” | “G6 sigue rechazando el token como estado final” sin revisar la evidencia posterior del 27/11. |

## Fuentes por repositorio

### Backend — resultados, matriz y dictamen

- [BE #392 — objetivo del informe y 15 casos trazables](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/issues/392)
- [PR #435 — informe del PO y GO condicionado](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/pull/435)
- [Informe del PO `informe-po-392-27nov.md`](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/blob/e906e064462ae2520f2b95f737537f905d787f3f/docs/evidencias/H5/informe-po-392-27nov.md)
- [Selección de 15 casos: 5 funcionales, 5 integración, 5 performance](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/blob/develop/docs/evidencias/H5/392-casos-15.md)
- [Matriz F-001…F-040 (#291/#299), PR #354 fusionado en main](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/blob/main/docs/evidencias/H5/MATRICES-TASK-H5-291-299.md)
- [BE #402 — suite checkout 9/9 en PostgreSQL 16 desechable](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/pull/402)
- [BE #383 — job de integración CI con PostgreSQL 16 y dobles](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/pull/383)
- [GitHub Actions run #45940874364 — workflow completo](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/actions/runs/45940874364)
- [Job 2 — Integración (PostgreSQL 16), success](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/actions/runs/45940874364/job/140314869858)
- [BE #318 — evidencia fuente del webhook de Despacho](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/issues/318#issuecomment-7202913749)
- [BE #313 — evidencia de publicación/cotejo del evento G7](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/issues/313#issuecomment-7182370357)
- [Ronda G7 por el BFF 19/19 (sin MFA)](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/blob/develop/docs/evidencias/H5/integracion-real/bff/2026-11-26/REAL-2026-11-26T21-00-23.847Z-7f8fc4c5.md)
- [Ronda G7/BFF 24/30 con MFA/OTP](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/blob/develop/docs/evidencias/H5/integracion-real/bff/2026-11-27/REAL-2026-11-27T01-20-27.576Z-bd39d232.md)

### Frontend — cobertura y E2E

- [FE #174 — publicación de reportes Vitest](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/pull/174)
- [FE #138 — E2E Playwright multi-módulo, evidencia parcial](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/issues/138)

### SPECS — contratos de integración

- [SPECS #20 — acuerdo/contrato del webhook de Despacho](https://github.com/Taller-SW-Web/G1-Marketplace-SPECS/pull/20)
- [SPECS #22 — evento de usuarios y contrato asíncrono](https://github.com/Taller-SW-Web/G1-Marketplace-SPECS/pull/22)
- La matriz Backend fija contratos OpenAPI de G6, G7 y G5, y un contrato Markdown de G2. En la evidencia inspeccionada, varios adaptadores siguen `LOCAL` o `BLOCKED`; el snapshot contractual por sí solo no es una prueba de runtime.

## Revisión previa a presentar

- Alinear el número de pedido del ejemplo de compra: **`PED-2026-00092`**. `PED-2026-90013` es el caso separado de entrega/reintento del informe PO.
- En G7, rotular **“19/19 por BFF; MFA fuera de esa ronda”** y citar por separado la ronda **24/30 con MFA/OTP**. No combinar ambos resultados en una sola cifra.
- En Despacho, rotular **“7 eventos de otros pedidos”**.
- En G6, usar el estado posterior al arreglo APIM/JWT y mencionar el incidente upstream como riesgo; no dejar el estado viejo “token aún rechazado” como estado final sin confirmarlo con Leo.
- Distinguir los **9/9 de #402** (suite checkout en DB desechable y Ventas MOCK) de las **6 suites/51 pruebas de #383** (gate CI).
- Nombrar E2E como parcial y los porcentajes FE como no consolidados hasta corregir el alcance de cobertura.
- Llevar la tabla de 15 casos y el informe del PO como respaldo enlazado/QR; no intentar proyectar sus detalles completos.








## Preguntas probables del profesor — respuestas con fuentes

Responde primero en una frase; si piden detalle, abre el enlace que acompaña la respuesta. Las etiquetas REAL/MOCK/LAB deben acompañar cualquier cifra.

### 1. ¿Cómo sabemos que una prueba de integración fue REAL?

> “Mostramos el entorno y la versión, la llamada y su respuesta, y el efecto confirmado en el módulo proveedor. Si usamos un doble o fixture, lo marcamos MOCK/LOCAL; no lo llamamos REAL.”

**Abrir:** [índice de reportes REAL](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/blob/develop/docs/evidencias/H5/integracion-real/README.md) y [matriz de 15 casos](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/blob/develop/docs/evidencias/H5/392-casos-15.md).

### 2. ¿La compra `PED-2026-00092` realmente quedó pagada?

> “Sí. El primer reporte terminó antes de ver el estado final. La lectura posterior confirmó PAGADO en Ventas; las consultas del historial y detalle dieron 200, y el replay con la misma clave devolvió el mismo pedido sin duplicarlo. La cotización y la revalidación de stock fueron MOCK.”

**Abrir:** [índice de la compra, con la lectura PAGADO y el replay](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/blob/develop/docs/evidencias/H5/integracion-real/README.md#compra-real-con-ventas-be-380-397-387) y [reporte sanitizado de la secuencia por el BFF](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/blob/develop/docs/evidencias/H5/integracion-real/compra/2026-11-26/REAL-2026-11-26T20-05-16.062Z-6afb7c7c.md).

### 3. ¿Entonces el checkout está integrado REAL de punta a punta?

> “No. Hay una compra REAL reportada por el BFF hacia Ventas, pero la suite automatizada usa Ventas MOCK y la cotización/revalidación también fueron simuladas. El E2E del navegador no completó una compra real.”

**Abrir:** [BE #402](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/pull/402), [FE #138](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/issues/138) e [informe del PO #435](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/blob/e906e064462ae2520f2b95f737537f905d787f3f/docs/evidencias/H5/informe-po-392-27nov.md).

### 4. ¿Se probó MFA? ¿Qué significa el 19/19 de G7?

> “El 19/19 corresponde a una ronda por el BFF que omitió el alta de una cuenta nueva y la rama MFA. Hay otra ronda, separada, con 24 de 30 solicitudes autorizadas, cero fallos y sin 429, que sí incluye el desafío MFA, OTP y emisión de sesión después de verificar el código. No sumamos las dos rondas.”

**Abrir:** [ronda 19/19, sin MFA](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/blob/develop/docs/evidencias/H5/integracion-real/bff/2026-11-26/REAL-2026-11-26T21-00-23.847Z-7f8fc4c5.md) y [ronda separada con MFA/OTP](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/blob/develop/docs/evidencias/H5/integracion-real/bff/2026-11-27/REAL-2026-11-27T01-20-27.576Z-bd39d232.md).

### 5. ¿Los siete eventos de Despacho corresponden al pedido `00092`?

> “No. Son siete `eventId` únicos —cinco DESPACHADO y dos ENTREGADO— de otros pedidos. El receptor rechazó un token inválido o ausente con 401. El despacho/entrega de `00092` quedó pendiente en ese corte.”

**Abrir:** [evidencia del webhook en BE #318](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/issues/318#issuecomment-7202913749) y [contrato SPECS #20](https://github.com/Taller-SW-Web/G1-Marketplace-SPECS/pull/20).

### 6. ¿Qué prueba el 9/9 de BE #402? ¿Fue CI?

> “Prueba persistencia y recuperación de checkout en PostgreSQL 16 desechable: 9 de 9, con Ventas simulada. El PR #402 describe ese 9/9 como una ejecución local. El paquete de revisión #425 registra que la suite se reincorporó al gate de CI #383; el corte de CI reportó seis suites y 51 de 51 pruebas. En cualquiera de los dos casos, Ventas simulada significa que no es una compra REAL contra el proveedor.”

**Abrir:** [BE #402, 9/9 con Ventas MOCK](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/pull/402), [BE #383, job de PostgreSQL en CI](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/pull/383), [BE #297, resultado del gate](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/issues/297), [run y job de CI](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/actions/runs/45940874364/job/140314869858) y [paquete #425, trazabilidad F-026](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/pull/425).

### 7. ¿Dónde están las pruebas negativas?

> “Hay respuestas negativas observadas en integraciones reales: el token inválido del webhook obtuvo 401; en aislamiento de pedidos, la cuenta B no pudo leer el pedido de la cuenta A y obtuvo 403. Las pruebas de errores 4xx, timeout y 5xx con dobles son otro nivel de prueba y no las presentamos como fallos reales del proveedor.”

**Abrir:** [BE #318, 401 del webhook](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/issues/318#issuecomment-7202913749), [índice REAL, aislamiento de cuentas](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/blob/develop/docs/evidencias/H5/integracion-real/README.md) y [BE #383, dobles HTTP en CI](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/pull/383).

### 8. ¿El E2E de Playwright quedó aprobado de punta a punta?

> “No. Se ejecutaron dos escenarios locales con fixtures, éxito y error. El intento contra Vercel terminó en 401 y no creó pedido. Por eso lo reportamos como evidencia parcial, no como E2E REAL completo.”

**Abrir:** [FE #138](https://github.com/Taller-SW-Web/G1-Marketplace-Frontend/issues/138).

### 9. ¿Los resultados de performance representan producción?

> “No. Los cinco casos k6 se corrieron en Docker local con terceros simulados. Sirven para comparar y ejercitar carga en ese laboratorio, pero no para prometer el mismo p95 ni disponibilidad en producción.”

**Abrir:** [cinco casos seleccionados de performance](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/blob/develop/docs/evidencias/H5/392-casos-15.md) y [reporte k6 BE #396](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/blob/154ecf03eed9cc0d50c5b81b10294c37dc2c1e02/docs/evidencias/H5/performance/be-391/reporte-final.md#casos-de-performance-para-be-392).

### 10. ¿Cuál es el estado real de G6?

> “Hubo un 403 durante la migración al APIM y luego se observó 200 tras ajustar el flujo de client-credentials/JWT. También hubo un 503 posterior de proveedor cuya causa no quedó determinada. Mostramos ambas cosas: recuperación observada y riesgo residual.”

**Abrir:** [informe del PO con cronología G6](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/blob/e906e064462ae2520f2b95f737537f905d787f3f/docs/evidencias/H5/informe-po-392-27nov.md#34-incidente-de-g6-productos-causa-externa).

### 11. ¿Por qué la recomendación es GO condicionado?

> “El PO aprobó avanzar con condiciones porque hay flujos centrales y casos trazables con evidencia, pero siguen límites documentados: checkout E2E real, algunos correos, cobertura/alcances y riesgos de proveedor. La recomendación no significa que todo el hito esté terminado.”

**Abrir:** [PR #435 y dictamen del PO](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/pull/435) y [BE #392, alcance de aceptación](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/issues/392).

### 12. ¿La matriz de 40 funciones equivale a las 15 pruebas del informe?

> “No. La matriz #354 es la trazabilidad extensa F-001 a F-040 por operación y caso. Los 15 casos de #392 son una selección: cinco funcionales, cinco de integración y cinco de performance. La matriz contiene también filas locales, bloqueadas y no cubiertas.”

**Abrir:** [matriz #354 en `main`](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/blob/main/docs/evidencias/H5/MATRICES-TASK-H5-291-299.md) y [selección de 15 casos en `develop`](https://github.com/Taller-SW-Web/G1-Marketplace-Backend/blob/develop/docs/evidencias/H5/392-casos-15.md).





