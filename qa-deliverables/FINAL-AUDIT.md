# Auditoría final de Reserva360

**Revisión actualizada:** 2026-12-10
**Conclusión:** las suites locales requeridas pasan y el workflow corregido se validó exitosamente en GitHub Actions. Reserva360 no está libre de defectos: DEF-001 sigue abierto.

## Alcance y fuentes

La auditoría contrasta el [enunciado y análisis](./00-intake/assignment-analysis.md), la [matriz](./00-intake/traceability-matrix.md), la [estrategia](./01-strategy/test-strategy.md), los planes y reportes por fase, el [README](../README.md), las salidas JSON/log actuales, las evidencias históricas de rendimiento y CI, la configuración [ci-cd.yml](../.github/workflows/ci-cd.yml) y el registro [DEF-001](./07-resilience/DEF-001.md).

La reejecución del 2026-12-10 abarcó validación, integración, contratos, UI/E2E y resiliencia. El push definitivo también ejecutó Smoke y Load en CI. No se repitieron los perfiles locales Stress/Spike; sus evidencias históricas se conservan.

## Cumplimiento de requisitos

| Requisito | Evaluación final | Evidencia / limitación |
|---|---|---|
| REQ-01 Estrategia | Cumplido | Arquitectura, alcance, ocho riesgos, niveles, herramientas, ambientes, datos, aislamiento, criterios y gates en [Test Strategy](./01-strategy/test-strategy.md). |
| REQ-02 Integración | Cumplido | INT-01 a INT-06: 6/6 con Booking e Inventory reales; reejecución [Jest JSON](./08-final-corrections/run-2026-12-10/integration/jest-results.json). |
| REQ-03 Contratos | Cumplido en la suite; transición CTR-05 explícitamente hipotética | Consumer 5/5 y Provider 7 interacciones. CTR-05 diferencia la operación POST tras GET positivo, y verifica propagación de 404/no confirmación. [Map](./03-contract/contract-map.md) y [evidencias actuales](./08-final-corrections/run-2026-12-10/contracts/). |
| REQ-04 UI/E2E | Cumplido | UI-01 a UI-05, 5/5 con Playwright; [JSON](./08-final-corrections/run-2026-12-10/ui/results.json). |
| REQ-05 Rendimiento | Cumplido con limitación de datos | Cuatro perfiles ejecutados con duración establecida; Load cumple los tres thresholds. Sólo se observaron dos reservas exitosas por perfil debido al inventario disponible; no se afirma carga sostenida exitosa. [Informe](./05-performance/performance-report.md). |
| REQ-06 CI/CD | Cumplido para el flujo obligatorio | El run definitivo [48471572951](https://github.com/091218madrid/Reserva-QA-Final/actions/runs/48471572951) terminó `success` en Ubuntu 24.04: gates, Load y artifact aprobados. |
| REQ-07 Trazabilidad | Cumplido | [Matriz](./00-intake/traceability-matrix.md) enlaza casos, requisitos, riesgos y resultados, con separaciones explícitas para caracterización y resultados remotos/locales. |
| REQ-08 README, evidencias y presentación | Parcial | README e informes permiten reproducir y revisar las suites. No se encontró una presentación/grabación independiente; confirmar si se exige su entrega. |

No se asigna una nota final: los porcentajes de la rúbrica no pueden convertirse en una calificación objetiva sin la evaluación del docente.

## Consistencia de casos, resultados y evidencias

| Suite final | Resultado | Observación de auditoría |
|---|---|---|
| `npm.cmd run validate` | PASS, exit 0 | Log de la reejecución final. |
| Integración | 6/6 PASS | La aserción normal de INT-01 espera HTTP 201. La expectativa 202 de la rama de demostración negativa no se incorporó a `main`. |
| Contrato Consumer | 5/5 PASS | CTR-05 verifica GET 200, POST 404 y que Booking no agregue reserva. |
| Contrato Provider | 7 interacciones PASS | Llamadas HTTP contra la app real. La fixture retira R101 para el POST de CTR-05. La comprobación negativa Pact existente confirma que un mismatch intencional se detecta; el comando completo termina exitosamente porque ese mismatch forma parte de la prueba negativa. |
| UI/E2E | 5/5 PASS, 1 worker | JSON/HTML actual de Playwright. No hubo fallos, por lo que no se generaron capturas/traces de fallo. |
| Resiliencia | 5/5 PASS como caracterización | RES-05 detecta divergencia, que sigue siendo un incumplimiento funcional documentado en DEF-001. |
| Rendimiento | Cuatro escenarios completos en la fase original | No se repitieron en la corrección final; los raw existentes permanecen intactos. Load mantiene thresholds aprobados y clasificación de 409 funcionales diferenciada de errores técnicos. |

## CTR-05 y significado del resultado

El proveedor devuelve el mismo 404 `ROOM_NOT_FOUND` al consultar una habitación inexistente y al reservarla. Para que CTR-05 no fuera un segundo GET equivalente a CTR-02, se modeló una secuencia diferenciada: disponibilidad de R101 positiva (200), seguida por un POST de reserva que devuelve 404. El consumer ejecuta Booking real contra Pact; el provider usa la ruta HTTP real y una fixture de estado en memoria que retira R101 antes del POST. Booking propaga status y estructura y no confirma una reserva.

Es una condición contractual hipotética entre solicitudes, no un defecto observado en producción. No se inventó un endpoint, no se cambió la lógica de negocio y no se afirma que la API ofrezca una operación externa para retirar habitaciones.

## DEF-001 y RES-05

[DEF-001](./07-resilience/DEF-001.md) permanece **Abierto**, severidad **Alta**, prioridad **P1 antes de uso productivo**. Reiniciar Inventory restablece su inventario en memoria, pero Booking retiene la reserva confirmada de R101. La inconsistencia se observó en la prueba; una doble reserva posterior es un riesgo inferido y no se reporta como ejecutada.

RES-05 es una prueba de caracterización exitosa porque detecta y registra este comportamiento. El requisito funcional de consistencia posterior a recuperación **no se cumple**. Esta distinción se conserva en estrategia, matriz, informe de resiliencia y README.

## Rendimiento, k6 y límites de datos

Los cuatro escenarios configurados y ejecutados fueron Smoke 1 min/1 VU, Load 6 min/hasta 20 VUs, Stress 9 min/hasta 60 VUs y Spike 4 min/hasta 40 VUs. En Load: `http_req_failed` 0.00%, GET p95 6.86 ms y reserva p95 9.98 ms, bajo los límites de 1%, 800 ms y 1500 ms. Para k6 v2.4.0, las banderas `false` del summary raw indican que el threshold no falló. Los raw no se modificaron.

Cada perfil reinició los servicios, pero el inventario en memoria ofrece sólo dos habitaciones reservables. Hubo dos respuestas 201 por perfil y las solicitudes restantes se clasificaron mayormente como 409 funcional `ROOM_UNAVAILABLE`; no se midieron reservas exitosas sostenidas. No se infiere un cuello de botella de producción ni se reejecutaron los perfiles en esta revisión.

## CI/CD y evidencia remota

- [Run definitivo 48471572951](https://github.com/091218madrid/Reserva-QA-Final/actions/runs/48471572951): commit `b24162e395be525ba9ee804d5c601f3a0b21cf6d`; conclusión `success`; pasó validación, k6 inspect, integración, resiliencia, Pact Consumer/Provider, Playwright, Smoke, Load y publicación del artifact.
- [Run 48464955537](https://github.com/091218madrid/Reserva-QA-Final/actions/runs/48464955537): exitoso en Ubuntu 24.04, push a `main`, commit `46c99920a352ce6df97aaee37d813458f05bcced`. Es anterior al gate de resiliencia y a la corrección de `pipefail`.
- [Run 48466660107](https://github.com/091218madrid/Reserva-QA-Final/actions/runs/48466660107): falla intencionalmente en Integration desde `qa/negative-gate-demo`; las fases posteriores se omitieron y el artifact conservó el JSON de integración. No es un defecto funcional y la rama no se fusionó.
- [Run 48464537534](https://github.com/091218madrid/Reserva-QA-Final/actions/runs/48464537534): reportado por el usuario, pero la comprobación previa respondió 404. No se declara verificado.

Las tuberías `tee` que inspeccionan k6 y verifican Provider usan `shell: bash` y `set -euo pipefail`. La prueba controlada devuelve 0 para un productor fallido canalizado sin `pipefail` y 1 con `set -euo pipefail`. El run definitivo ejecutó satisfactoriamente los pasos corregidos; no se hizo una mutación negativa remota del gate Provider. La publicación usa `if: always()` y el artifact del run definitivo está disponible.

El commit de implementación `b24162e395be525ba9ee804d5c601f3a0b21cf6d` se publicó en `main`. La rama temporal `qa/negative-gate-demo` sigue publicada en `6624ce582a63eeeed671b1bc55bcfc8a496880ff`; no se fusionó ni eliminó.

## Auditoría de dependencias

El resultado documentado de `npm audit` es **18 vulnerabilidades moderadas** en el árbol completo, ubicadas en dependencias de desarrollo de Jest, y **0 vulnerabilidades reportadas** con `npm audit --omit=dev`. No se ejecutó `npm audit fix`/`--force`. Los archivos JSON de audit se conservan en la evidencia CI/CD.

## Limitaciones pendientes y acciones

1. Resolver DEF-001 antes de cualquier uso productivo; no se corrigió en esta entrega.
2. Si se requiere certeza de bloqueo específica de Provider, ejecutar una negativa controlada en un branch temporal, verificar que el gate falle y conservar su artifact.
3. Confirmar con la rúbrica/docente si se requiere presentación o grabación separada.
4. Considerar el límite de sólo dos reservas exitosas por perfil al interpretar métricas de rendimiento.
