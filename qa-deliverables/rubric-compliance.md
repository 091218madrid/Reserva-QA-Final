# Cumplimiento de rúbrica — Reserva360

Evaluación documental basada en el enunciado y la matriz de trazabilidad. Los estados describen la evidencia observada y no representan una calificación asignada por el docente.

| Requisito | Peso indicado | Evidencia | Estado de cumplimiento | Observaciones |
|---|---:|---|---|---|
| REQ-01 Estrategia de testing | 15% | [Test Strategy](./01-strategy/test-strategy.md) | Cumplido | Incluye sistema, alcance, ocho riesgos y mitigaciones, trazabilidad, niveles, herramientas, ambientes, datos, aislamiento, criterios, quality gates, resiliencia y límites. |
| REQ-02 Pruebas de integración | 15% | [Plan de integración](./02-integration/integration-test-plan.md), [Jest JSON final](./08-final-corrections/run-2026-12-10/integration/jest-results.json) | Cumplido | Seis escenarios reales Booking/Inventory; 6/6 en la última ejecución. |
| REQ-03 Pruebas de contrato | 15% | [Plan](./03-contract/contract-test-plan.md), [mapa](./03-contract/contract-map.md), [evidencias finales](./08-final-corrections/run-2026-12-10/contracts/) | Cumplido con escenario hipotético explícito | Consumer 5/5, Provider 7 interacciones. CTR-05 comprueba GET 200 seguido de POST 404, propagación y ausencia de reserva; no representa un defecto observado en producción. |
| REQ-04 UI/E2E | 15% | [Plan UI](./04-ui-e2e/ui-test-plan.md), [Playwright JSON](./08-final-corrections/run-2026-12-10/ui/results.json) | Cumplido | Cinco escenarios PASS, un worker; Chromium/Chrome según entorno configurado. |
| REQ-05 Rendimiento | 20% | [Informe k6](./05-performance/performance-report.md), JSON y logs originales | Cumplido con limitación documentada | Cuatro perfiles completados con duraciones oficiales. Load pasa thresholds; sólo dos reservas exitosas por perfil debido al inventario limitado. No se reejecutaron en la revisión final. |
| REQ-06 CI/CD | 15% | [Workflow](../.github/workflows/ci-cd.yml), [estrategia CI](./06-cicd/pipeline-strategy.md), [run definitivo](https://github.com/091218madrid/Reserva-QA-Final/actions/runs/48471572951) | Cumplido | La versión final pasó los gates obligatorios y Load en Ubuntu 24.04; el artifact se publicó. Stress/Spike se omitieron por diseño, pues son manuales. |
| REQ-07 Trazabilidad | Incluido en entregables | [Matriz](./00-intake/traceability-matrix.md) | Cumplido | Casos ligados a requisitos, riesgos, resultados y artefactos; RES-05 distingue caracterización de incumplimiento funcional. |
| REQ-08 README, evidencias y presentación | 5% | [README](../README.md), [Informe final](./FINAL-REPORT.md), [auditoría](./FINAL-AUDIT.md) | Parcial | README y evidencias reproducibles presentes. No se encontró archivo separado de presentación/grabación; confirmar si debe entregarse. |

## Hallazgos que afectan la evaluación

- **DEF-001** permanece abierto, severidad Alta y prioridad P1 antes de uso productivo. La inconsistencia está observada; RES-05 pasa sólo como caracterización.
- El entorno de resiliencia usa estado en memoria; el reinicio de Inventory pierde los holds que Booking conserva como reservas confirmadas.
- Las métricas k6 son locales y el inventario agotado limita las reservas exitosas; los resultados no representan carga sostenida de reservas exitosas ni capacidad productiva.
- No se ejecutó una negativa remota que mutara específicamente el paso Pact Provider; la propagación se verificó localmente y el paso pasó en el run definitivo.
- El audit reportó 18 vulnerabilidades moderadas en dependencias de desarrollo y cero en dependencias de producción.

## Evidencia primaria

- [Informe final](./FINAL-REPORT.md)
- [Auditoría final](./FINAL-AUDIT.md)
- [Matriz de trazabilidad](./00-intake/traceability-matrix.md)
- [Informe de resiliencia y DEF-001](./07-resilience/resilience-report.md)
- [Evidencia de correcciones finales](./08-final-corrections/run-2026-12-10/)
