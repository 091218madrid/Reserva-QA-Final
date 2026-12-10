# Informe final de QA — Reserva360

**Fecha de cierre de esta revisión:** 2026-12-10
**Estado:** commit `b24162e395be525ba9ee804d5c601f3a0b21cf6d` publicado en `origin/main`; ejecución definitiva de GitHub Actions exitosa.

## Resumen ejecutivo

Se completaron las suites de integración, contratos, UI/E2E, rendimiento, resiliencia y CI/CD, con evidencia local y remota. Las cinco suites solicitadas en la última revalidación terminaron correctamente. El hallazgo **DEF-001** permanece abierto (severidad Alta, prioridad P1 antes de uso productivo): al reiniciar Inventory, su estado en memoria vuelve a marcar R101 disponible mientras Booking conserva una reserva confirmada. RES-05 pasa como prueba de caracterización, pero el criterio funcional de consistencia continúa incumplido.

La corrección final de CI protege las tuberías `tee` mediante `shell: bash` y `set -euo pipefail`. Se comprobó localmente que una tubería fallida devuelve código distinto de cero con esta configuración. El workflow corregido se ejecutó en GitHub Actions en el run [48471572951](https://github.com/091218madrid/Reserva-QA-Final/actions/runs/48471572951), con conclusión `success`.

CTR-05 ahora comprueba el escenario contractual hipotético GET de disponibilidad 200 seguido de POST de reserva 404 `ROOM_NOT_FOUND`. Booking propaga el error y no registra reserva. La transición se construye con un estado de prueba Pact; no es una conducta observada en producción.

## Arquitectura y alcance

Reserva360 es una aplicación distribuida con interfaz/gateway, Inventory API y Booking API. Booking consulta disponibilidad y solicita la reserva a Inventory antes de confirmar. Las pruebas utilizan los servicios reales, puertos aislados y datos en memoria controlados. La factory de Inventory facilita la inyección del fixture Pact sin agregar rutas ni cambiar el comportamiento de arranque normal.

La entrega incluye la estrategia y trazabilidad, integración Jest/Supertest, contratos Pact Consumer/Provider, Playwright, perfiles k6, resiliencia y CI GitHub Actions. No se modificó la lógica de negocio.

## Resultados confirmados

| Fase | Resultado | Evidencia actual o histórica |
|---|---|---|
| Validación | `npm.cmd run validate`: PASS | [Log de validación](./08-final-corrections/run-2026-12-10/validate.log) |
| Integración | 6/6 PASS | [Jest JSON](./08-final-corrections/run-2026-12-10/integration/jest-results.json) |
| Contrato | Consumer 5/5 PASS; Provider 7 interacciones PASS | [Resultados Consumer](./08-final-corrections/run-2026-12-10/contracts/consumer-results.txt), [Provider](./08-final-corrections/run-2026-12-10/contracts/provider-verification.txt) y [Pact JSON](./08-final-corrections/run-2026-12-10/contracts/pacts/Booking%20API-Inventory%20API.json) |
| UI/E2E | 5/5 PASS, un worker | [Resultados Playwright JSON](./08-final-corrections/run-2026-12-10/ui/results.json) y [reporte HTML](./08-final-corrections/run-2026-12-10/ui/html-report/) |
| Resiliencia | 5/5 PASS como caracterización | [Jest JSON](./08-final-corrections/run-2026-12-10/resilience/jest-results.json) y [observaciones](./08-final-corrections/run-2026-12-10/resilience/resilience-observations.json) |
| `tee` / `pipefail` | sin `pipefail`: exit 0; con `set -euo pipefail`: exit 1 | [Prueba controlada](./08-final-corrections/run-2026-12-10/ci/tee-pipefail-test.txt) |
| Rendimiento | Smoke, Load, Stress y Spike completaron las duraciones configuradas en la fase de rendimiento; Load cumple los thresholds | [Informe y métricas originales](./05-performance/performance-report.md) |
| CI/CD remoto | Run definitivo exitoso para el commit de implementación; Load pasó y se publicó `reserva360-run-48471572951-attempt-1` | [Run 48471572951](https://github.com/091218madrid/Reserva-QA-Final/actions/runs/48471572951) y [estrategia CI/CD](./06-cicd/pipeline-strategy.md) |

Comandos de revalidación local, todos con exit code 0:

```cmd
npm.cmd run validate
npm.cmd run test:integration
npm.cmd run test:contract
npm.cmd run test:ui
npm.cmd run test:resilience
```

Los detalles de resultados por caso y el mapeo de requisitos se encuentran en la [matriz de trazabilidad](./00-intake/traceability-matrix.md). Las evidencias nuevas se guardaron bajo `08-final-corrections/run-2026-12-10/`; las evidencias históricas, incluidos los resultados raw de k6, no fueron sobrescritas ni se repitieron los perfiles de rendimiento.

## Contratos y cambio final

CTR-05 ejecuta Booking real contra un mock Pact: GET `/rooms/R101/availability` responde 200/disponible y el POST `/rooms/R101/reserve` responde 404 `ROOM_NOT_FOUND`. Se valida propagación de status y cuerpo, además de que el listado de Booking permanezca vacío. Provider verification usa Inventory real por HTTP y prepara una colección de prueba sin R101 antes de llamar la ruta POST existente. El escenario demuestra compatibilidad bajo un cambio de estado hipotético; no afirma que el servicio produzca espontáneamente esa transición ni que haya ocurrido en producción.

## Defectos, riesgos y límites

- **DEF-001** queda abierto, severidad Alta, prioridad P1 antes de uso productivo. No se corrigió.
- RES-05 observa con éxito la divergencia entre Inventory reiniciado y la reserva retenida en Booking; ese resultado no convierte el criterio de consistencia en PASS.
- El almacenamiento en memoria limita la persistencia y el perfil de carga. Sólo dos reservas por ejecución de k6 fueron exitosas; los percentiles de POST representan principalmente respuestas funcionales 409 tras agotar el inventario.
- `npm audit` documentó 18 vulnerabilidades moderadas en dependencias de desarrollo de Jest y cero vulnerabilidades reportadas para producción. No se ejecutó `npm audit fix`.
- No se ejecutó una mutación negativa remota específica para probar `pipefail` en Provider; el test controlado de semántica se hizo localmente. El run definitivo sí ejercitó correctamente Provider, resiliencia y k6.
- No se identificó un archivo separado de presentación/grabación; confirmar si la rúbrica requiere ese artefacto.

## Evidencia de GitHub Actions

- [Ejecución definitiva 48471572951](https://github.com/091218madrid/Reserva-QA-Final/actions/runs/48471572951): commit `b24162e395be525ba9ee804d5c601f3a0b21cf6d`; conclusión `success`; validación, integración, resiliencia, Pact Consumer/Provider, Playwright, Smoke, Load y publicación de artifact aprobados.
- [Ejecución exitosa 48464955537](https://github.com/091218madrid/Reserva-QA-Final/actions/runs/48464955537): exitosa en `ubuntu-24.04`, versión previa a la incorporación de resiliencia y a `pipefail`.
- [Ejecución negativa 48466660107](https://github.com/091218madrid/Reserva-QA-Final/actions/runs/48466660107): fallo intencional de integración en `qa/negative-gate-demo`; los pasos posteriores fueron omitidos y el artifact se conservó. No es un defecto de negocio ni se fusionó a `main`.
- [Ejecución reportada 48464537534](https://github.com/091218madrid/Reserva-QA-Final/actions/runs/48464537534): el enlace devolvió 404 en la verificación previa; se conserva como referencia reportada, no como resultado confirmado.

El estado y la evaluación detallada de requisitos están en la [auditoría final](./FINAL-AUDIT.md) y en el [cumplimiento de rúbrica](./rubric-compliance.md).
