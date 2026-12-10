# Estrategia integral de pruebas — Reserva360

## 1. Propósito y objetivos de calidad

Esta estrategia define cómo validar Reserva360 sin sustituir ni modificar su lógica de negocio. El objetivo es demostrar que:

- Booking API integra correctamente con Inventory API.
- Los contratos de disponibilidad y reserva permanecen compatibles.
- Los usuarios pueden consultar habitaciones y confirmar reservas desde la interfaz.
- El sistema mantiene comportamiento controlado ante datos inválidos, datos faltantes y fallos de dependencias.
- La carga, el bloqueo por concurrencia y la recuperación pueden observarse con métricas reproducibles.
- El pipeline impide entregar cambios que fallen suites obligatorias o thresholds.

## 2. Arquitectura y flujo crítico

Reserva360 contiene tres procesos locales:

| Componente | Puerto | Responsabilidad |
|---|---:|---|
| Frontend + Gateway | 3000 | Renderiza la interfaz y enruta las solicitudes `/api/*` |
| Inventory API | 4001 | Lista habitaciones, consulta disponibilidad y cambia una habitación a no disponible |
| Booking API | 4002 | Valida la reserva, consulta Inventory y registra una reserva confirmada |

El flujo crítico comienza con `GET /api/inventory/rooms`. Al enviar el formulario, el frontend llama a `POST /api/bookings/bookings`. Booking API valida el nombre, habitación y número de noches; consulta `/rooms/:id/availability`; solicita `/rooms/:id/reserve`; y sólo entonces crea una reserva `CONFIRMED`.

Los datos iniciales son R101 disponible, R102 disponible y R103 no disponible. Todos se mantienen en memoria y se reinician al reiniciar los procesos.

## 3. Alcance

Incluido:

- Integración HTTP real entre Booking API e Inventory API.
- Contratos Pact de consumidor/proveedor.
- Cinco o más escenarios UI/E2E con Playwright.
- Escenarios k6 Smoke, Load, Stress y Spike.
- Prueba adicional de doble reserva o concurrencia.
- Caída y recuperación controlada de Inventory API.
- Pipeline PR/main, Quality Gates y artifacts.
- Análisis de cuellos de botella y trazabilidad.

Fuera de alcance:

- Desarrollo de nuevas funcionalidades de negocio.
- Pruebas destructivas o carga contra servicios productivos o compartidos.
- Auditoría formal de seguridad o cumplimiento normativo.
- Evaluación de persistencia externa, autenticación o datos reales.
- Ejecución obligatoria de Stress/Spike/Soak en cada PR.
- Garantía de capacidad productiva a partir de thresholds académicos.

## 4. Registro de riesgos

| ID | Fallo | Probabilidad | Impacto | Prioridad | Mitigación y verificación |
|---|---|---|---|---|---|
| RSK-01 | Dos reservas usan o intentan usar el mismo inventario | Alta | Alta | Crítica | Reiniciar servicios entre casos; integración concurrente INT-06; UI UI-02 y UI-05 |
| RSK-02 | Inventory cambia de disponible a reservado entre comprobación y reserva | Alta | Alta | Crítica | Verificar disponibilidad y conflicto con integration/contrato; reinicio controlado |
| RSK-03 | Inventory no está disponible o responde lentamente | Media | Alta | Alta | Detener Inventory localmente; verificar 503, ausencia de reserva y recuperación posterior |
| RSK-04 | Validación distinta o confusa entre UI y Booking API | Media | Media | Alta | Validar nombres, habitación y noches 1–30 en integración y Playwright |
| RSK-05 | Estado compartido hace que pruebas dependan unas de otras | Alta | Media | Alta | Reiniciar los tres procesos antes de cada ejecución o suite aislada; datos sintéticos controlados |
| RSK-06 | Cambio incompatible entre consumidor y proveedor | Media | Alta | Alta | Pact consumer/provider; verificar rutas, campos, métodos y códigos HTTP |
| RSK-07 | Degradación o saturación durante carga | Media | Alta | Alta | k6 con métricas, thresholds y límites locales definidos por ambiente |
| RSK-08 | Pipeline entrega artefactos sin ejecutar o sin superar las suites | Media | Alta | Alta | Quality Gates, fail-fast, logs y artifacts obligatorios |

## 5. Estrategia por nivel

### Integración

Jest y Supertest verificarán servicios Express reales iniciados localmente. Las pruebas comprobarán estado HTTP, estructura JSON, propagación de errores y efectos observables sobre inventario y reservas.

Se cubrirán como mínimo seis comportamientos diferenciados:

1. Reserva exitosa.
2. Habitación no disponible.
3. Habitación inexistente.
4. Datos inválidos sin invocar innecesariamente Inventory.
5. Inventory indisponible.
6. Doble reserva o concurrencia, como requisito adicional.

Las pruebas serán independientes y reiniciarán los procesos cuando sea necesario. No se considerará una prueba de integración que sólo haga mock de los servicios bajo prueba.

### Contratos

Pact cubrirá cinco relaciones mínimas desde Booking API como consumidor hacia Inventory API como proveedor:

- Disponibilidad exitosa 200.
- Habitación inexistente 404.
- Conflicto al reservar 409.
- Reserva exitosa 200.
- Disponibilidad positiva seguida de 404 `ROOM_NOT_FOUND` en el POST de reserva; Booking debe propagar el error y no confirmar.

Los contratos deben validar método, ruta, parámetros, request/response, códigos HTTP y campos obligatorios. CTR-05 representa un cambio de estado hipotético entre GET de disponibilidad y POST de reserva. Consumer Pact ejecuta Booking real; Provider verification usa el endpoint HTTP real y una fixture de estado que retira R101 antes del POST. No se inventa una ruta ni se afirma que el cambio haya ocurrido en producción. El contrato es independiente de las pruebas de integración.

### UI/E2E

Playwright automatizará cinco escenarios mínimos:

- Renderizado de habitaciones disponibles.
- R103 excluido de la selección.
- Reserva válida y confirmación.
- Datos incompletos o inválidos con mensaje comprensible.
- Actualización visible de disponibilidad y listado después de reservar.

Se usarán roles, etiquetas, texto y test IDs sólo si se incorporan. No se usarán XPath ni esperas fijas.

### Rendimiento

k6 ejercitará consultas a habitaciones y creación de reservas. Los escenarios serán:

- Smoke: 1 VU durante 1 minuto.
- Load: incremento progresivo hasta 20 VUs durante 6 minutos.
- Stress: incremento progresivo hasta 60 VUs durante 9 minutos.
- Spike: subida en 5 segundos hasta 40 VUs y descenso controlado, durante 4 minutos.

Los supuestos de carga son académicos y pueden ajustarse si el equipo comprueba limitaciones de CPU, memoria o red del ambiente local. No se ejecutarán contra infraestructura productiva.

Se medirán por separado consultas y creación de reservas mediante `http_req_duration`, `http_req_failed`, `http_reqs` y `checks`.

### Resiliencia

Se ejecutará exclusivamente con Inventory y Booking locales en los puertos aislados 4701/4702. La secuencia valida operación normal, detiene sólo Inventory, solicita una reserva y comprueba 503 `INVENTORY_SERVICE_UNAVAILABLE` sin agregar otra reserva. Después reinicia Inventory, espera `GET /health` con un readiness check acotado y confirma una nueva reserva sin reiniciar Booking. No se usan sleeps fijos ni reintentos de operaciones de reserva.

La suite registra el tiempo desde el inicio de la interrupción hasta que Inventory vuelve a responder health 200, además del tiempo de arranque a readiness. La ejecución original observó 214.03 ms y 198.99 ms, respectivamente; la comprobación pre-commit observó 228.21 ms y 213.95 ms. Son mediciones puntuales, no thresholds ni SLO.

RES-05 caracteriza la consecuencia observable del almacenamiento en memoria: tras reiniciar Inventory, R101 vuelve a disponible mientras Booking conserva la reserva `CONFIRMED` B0001; la nueva reserva B0002/R102 sí queda reflejada como no disponible. La aserción de caracterización pasa al observar ese estado, pero el criterio funcional de consistencia posterior a la recuperación falla y queda registrado como [DEF-001](../07-resilience/DEF-001.md). La caída controlada demuestra el manejo 503 y la recuperación del flujo, no resiliencia productiva.

### Seguridad y observabilidad

No hay autenticación ni secretos configurados en la aplicación. La estrategia comprobará entrada controlada y salida JSON, pero no realizará una evaluación de seguridad formal.

Se capturarán logs de procesos y respuestas HTTP. Las métricas k6 serán los indicadores de rendimiento disponibles. No se afirmará tracing distribuido ni observabilidad avanzada porque no está implementada en el proyecto.

## 6. Herramientas y justificación

| Herramienta | Justificación |
|---|---|
| Jest | Runner maduro con aserciones, mocks acotados y reportes compatibles con CI |
| Supertest | Permite probar las rutas Express sobre HTTP real sin navegador |
| Pact | Verifica compatibilidad del consumidor/proveedor con contratos independientes de integración |
| Playwright | Navegador reproducible y locators mantenibles para la UI entregada |
| k6 | Ejecución declarativa de carga con thresholds y métricas HTTP |
| GitHub Actions | Automatiza PR/main y publica artifacts sin requerir infraestructura adicional |

Las decisiones son compatibles con Express y Node.js 22 del pipeline. No se agregaron dependencias para resiliencia; se reutilizan Jest, Supertest y los servicios Express reales.

## 7. Ambientes y configuración

| Uso | Configuración |
|---|---|
| Desarrollo local | `npm start` o procesos individuales, puertos 3000/4001/4002 |
| Integración | Jest inicia o controla los servicios definidos por entorno |
| Resiliencia | Jest inicia Inventory/Booking reales en puertos aislados 4701/4702 y reinicia sólo Inventory durante la prueba |
| Contrato | Consumer ejecuta pactos; provider verification inicia Inventory real |
| UI | Gateway y tres servicios ejecutándose en localhost |
| k6 | Local o ambiente dedicado únicamente |
| CI | Servicios aislados en runner y puertos reservados |

### Variables existentes

- `INVENTORY_PORT=4001`
- `BOOKING_PORT=4002`
- `PORT=3000`
- `INVENTORY_URL=http://localhost:4001`
- `BOOKING_URL=http://localhost:4002`

No existen secretos obligatorios en la arquitectura base. Si el pipeline los requiere para artifacts o despliegues futuros, se registrarán únicamente por nombre.

## 8. Datos y aislamiento

Los datos sintéticos previstos son R101, R102 y R103. Las pruebas utilizarán nombres de huésped artificiales y valores válidos dentro de 1–30 noches.

Antes de una suite que altere el estado o antes de pruebas dependientes del inventario:

1. Detener todos los procesos locales.
2. Iniciar Inventory y Booking con puertos y URLs definidos.
3. Iniciar Gateway.
4. Verificar los health endpoints.
5. Ejecutar la suite desde datos iniciales.
6. Reiniciar al completar casos que consumen habitaciones.

UI, integración y contratos podrán verificar estado inicial porque R101 y R102 están disponibles. Los casos deben evitar asumir que una reserva se mantiene después de reiniciar. Para Playwright se recomienda reiniciar servicios al inicio de cada suite y no compartir estado con k6.

## 9. Criterios de entrada y salida

### Entrada

- Node.js 20+ disponible.
- Dependencias instaladas reproduciblemente.
- Servicios 3000/4001/4002 levantados y health checks exitosos.
- Datos iniciales disponibles.
- Scripts de prueba registrados y documentados.
- Ambientes locales o dedicados definidos.

### Salida

- Integración: al menos cinco casos aprobados y todas las aserciones observadas.
- Contrato: cinco verificaciones aprobadas en consumer y provider.
- Contrato: CTR-05 debe comprobar que Booking propaga el 404 de la operación POST después de una disponibilidad positiva y que no registra una reserva.
- UI: cinco escenarios aprobados con selectores mantenibles.
- k6: cuatro escenarios configurados, smoke aprobado y métricas publicadas.
- Resiliencia: caída y recuperación observadas.
- Pipeline: PR y `main` tienen resultados y artifacts.
- No quedan bugs críticos sin plan de remediación.

### Suspensión y reanudación

La ejecución se suspende ante indisponibilidad general del ambiente, colisiones de puerto, datos compartidos fuera de control o carga accidental sobre destino no local/dedicado.

La reanudación requiere restaurar procesos, reiniciar datos, verificar salud y repetir desde el caso o suite afectada. No se continúa a Stress/Spike mientras el Smoke no esté estable.

## 10. Quality Gates y métricas

### Quality Gates obligatorios

- Cualquier suite obligatoria fallida bloquea el pipeline.
- El smoke k6 debe cumplir los thresholds del enunciado.
- Pact debe validar contrato de consumidor y proveedor.
- Playwright debe completar las cinco jornadas sin aserciones débiles.
- Reportes y evidencias deben existir como artifacts.

### Thresholds k6

- `http_req_failed < 1%` en Load.
- p95 de respuestas GET `< 800 ms`.
- p95 del flujo de reserva `< 1500 ms`.
- Los thresholds son objetivos de laboratorio; no garantizan capacidad productiva.

Los incumplimientos se clasificarán como funcionales, saturación o limitación del ambiente. Los Stress/Spike se interpretarán con métricas, no como aprobación automática.

### Métricas

- Cobertura de requisitos y riesgos por caso.
- Pass rate por suite.
- Número de fallos críticos, altos y medios.
- p50/p95/p99 de duración cuando k6 esté disponible.
- Porcentaje de `http_req_failed`.
- `http_reqs` y volumen de checks.
- Recuperación posterior a caída de Inventory.
- Contratos compatibles e incompatibles detectados.

## 11. Estrategia de resiliencia

El experimento real y acotado se ejecutó con Booking e Inventory en localhost, sin modificar la lógica de negocio. La interrupción termina sólo el proceso Inventory; Booking permanece en ejecución y debe devolver 503 sin registrar una reserva. Luego se reinicia Inventory, se mide su readiness y se comprueba una reserva válida posterior.

Resultado original: 5/5 escenarios aprobaron. Booking devolvió 503 y mantuvo el conteo de reservas en 1 durante la caída. Inventory volvió a health 200 en 198.99 ms desde el arranque (214.03 ms desde el inicio de la interrupción); Booking conservó su PID y completó la reserva posterior con HTTP 201. La revalidación pre-commit también pasó 5/5, con readiness en 213.95 ms (228.21 ms desde la interrupción).

La verificación post-recuperación también detectó que el hold anterior de R101 se pierde al reiniciar Inventory: Booking aún lista B0001 como `CONFIRMED`, pero Inventory reporta R101 disponible. R102, reservada después de recuperar, sí aparece no disponible. Es una inconsistencia observada atribuible al estado en memoria. RES-05 pasa como caracterización; la consistencia funcional no pasa y se clasifica como DEF-001. La suite no ejecutó un segundo intento sobre R101, por lo que la doble reserva es un impacto potencial, no un resultado medido.

Los runs remotos 48464955537 y 48466660107 son anteriores a la incorporación de resiliencia y a la corrección `pipefail`. La versión final se ejecutó en el run [48471572951](https://github.com/091218madrid/Reserva-QA-Final/actions/runs/48471572951), con los quality gates y Load exitosos. La propagación local de errores por `tee` también se comprobó: exit 0 sin `pipefail` y exit 1 con `set -euo pipefail`.

El experimento no demuestra tolerancia a producción ni disponibilidad continua. No se implementan timeout configurable, retry, backoff, circuit breaker, idempotency key ni reconciliación; no se agregaron mecanismos artificiales para la prueba.

## 12. Limitaciones conocidas

- Inventory y Booking mantienen estado en memoria y no tienen base de datos.
- No existe bloqueo transaccional entre disponibilidad y reserva.
- No existe idempotency key ni reconciliación para reintentos ambiguos.
- Un reinicio cambia completamente el estado y las reservas.
- No existe autenticación ni autorización.
- El health del Gateway no verifica por sí mismo todas las dependencias.
- No hay métricas, tracing ni request ID distribuido.
- Booking devuelve un 503 controlado ante caída de Inventory, pero no implementa timeout, retry o circuit breaker configurable.
- El proyecto no incluye base de datos ni persistencia durable; los reinicios de Inventory pierden sus holds.
- El workflow remoto exitoso y la comprobación negativa tienen evidencias en GitHub Actions; el enlace del run fallido inicial no es verificable por responder 404.
- La etapa CI de resiliencia se añadió después de esos runs históricos; su ejecución local y su paso en el run definitivo 48471572951 fueron exitosos.
- Los resultados de rendimiento dependen del hardware del runner y no pueden extrapolarse a producción.
