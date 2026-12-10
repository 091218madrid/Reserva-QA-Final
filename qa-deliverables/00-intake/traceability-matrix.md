# Matriz de trazabilidad

## Casos de prueba

| Caso | Requisito | Riesgo | Nivel | Evidencia esperada | Estado |
|---|---|---|---|---|---|
| INT-01 Reserva disponible | REQ-02 | RSK-01, RSK-02 | Integración real | 201, reserva CONFIRMED e inventario actualizado | PASS |
| INT-02 Habitación no disponible | REQ-02 | RSK-01, RSK-02 | Integración real | 409 ROOM_UNAVAILABLE y sin reserva confirmada | PASS |
| INT-03 Habitación inexistente | REQ-02 | RSK-02, RSK-06 | Integración real | 404 ROOM_NOT_FOUND propagado controladamente | PASS |
| INT-04 Datos inválidos | REQ-02 | RSK-04 | Integración real | 400 VALIDATION_ERROR y ninguna llamada innecesaria a Inventory | PASS |
| INT-05 Inventory caído | REQ-02 | RSK-03 | Integración/fallo controlado | 503 INVENTORY_SERVICE_UNAVAILABLE y sin reserva confirmada | PASS |
| INT-06 Doble reserva o concurrencia | REQ-02, aprob. adicional | RSK-01, RSK-02 | Integración real | Ninguna reserva inconsistente y conflicto controlado | PASS |
| CTR-01 Disponibilidad exitosa | REQ-03 | RSK-06 | Contrato | Método, ruta y respuesta 200 compatibles | PASS — consumer y provider |
| CTR-02 Habitación inexistente | REQ-03 | RSK-06 | Contrato | 404 y estructura de error compatibles | PASS — consumer y provider |
| CTR-03 Conflicto al reservar | REQ-03 | RSK-01, RSK-06 | Contrato | POST de reserva y respuesta 409 compatibles | PASS — consumer y provider |
| CTR-04 Reserva exitosa | REQ-03 | RSK-06 | Contrato | POST de reserva y respuesta 200 compatibles | PASS — consumer y provider |
| CTR-05 Disponibilidad positiva seguida de 404 al reservar | REQ-03 | RSK-03, RSK-06 | Contrato Consumer/Provider | GET R101 200; POST R101 404 `ROOM_NOT_FOUND`; Booking propaga el error sin confirmar | PASS Consumer y Provider; estado de transición hipotético, no observado en producción |
| UI-01 Pantalla y habitaciones | REQ-04 | RSK-04 | Playwright | Habitaciones visibles y estado mostrado | PASS |
| UI-02 Habitación no disponible | REQ-04 | RSK-01, RSK-04 | Playwright | R103 ausente de opciones seleccionables | PASS |
| UI-03 Reserva válida | REQ-04 | RSK-01, RSK-04 | Playwright | Confirmación visible y reserva registrada | PASS |
| UI-04 Validación incompleta | REQ-04 | RSK-04 | Playwright | Mensaje comprensible sin reserva | PASS |
| UI-05 Actualización posterior | REQ-04 | RSK-01, RSK-05 | Playwright | Habitación usada deja de estar disponible y aparece en listado | PASS |
| PERF-01 Smoke | REQ-05 | RSK-07 | k6 | 1 VU, 1 minuto; 120 requests, 2 reservas y 58 conflictos esperados | PASS |
| PERF-02 Load | REQ-05 | RSK-07 | k6 | 6 minutos, máximo 20 VUs; thresholds aprobados en consola y summary-export (`false` = no falló en k6 v2.4.0) | PASS |
| PERF-03 Stress | REQ-05 | RSK-07 | k6 | 9 minutos, máximo 60 VUs; sin errores técnicos observados | PASS — límites de datos documentados |
| PERF-04 Spike | REQ-05 | RSK-07 | k6 | 4 minutos, subida a 40 VUs en 5 s; sin errores técnicos observados | PASS — límites de datos documentados |
| RES-01 Operación normal | REQ-02, aprobado adicional | RSK-03, RSK-05 | Resiliencia | Health 200 en ambos servicios; reserva R101 201 y cambio observable de inventario | PASS |
| RES-02 Interrupción controlada | REQ-02, aprobado adicional | RSK-03 | Resiliencia | Inventory termina por SIGTERM; Booking permanece activo | PASS |
| RES-03 Reserva durante caída | REQ-02, aprobado adicional | RSK-03 | Resiliencia | Booking devuelve 503 `INVENTORY_SERVICE_UNAVAILABLE`; reservas sin cambios | PASS |
| RES-04 Recuperación sin reiniciar Booking | REQ-02, aprobado adicional | RSK-03 | Resiliencia | Inventory vuelve a health 200; Booking conserva PID y procesa R102 con 201; última corrida pre-commit: 228.21 ms desde interrupción (213.95 ms desde arranque) | PASS |
| RES-05 Estado después de recuperar | REQ-02, aprobado adicional | RSK-03, RSK-05 | Resiliencia | Caracteriza el reinicio; R101 vuelve a disponible en Inventory aunque Booking conserva su reserva confirmada | PASS de caracterización; FAIL del criterio funcional de consistencia — DEF-001 |
| CI-01 Quality Gates | REQ-06, REQ-07 | RSK-08 | GitHub Actions | Runs 48464955537 y 48466660107 verificaron una versión previa; la versión corregida aún no tiene run remoto | Pipefail verificado localmente; resiliencia y workflow corregido requieren run remoto |
| CI-02 Evidencias | REQ-06, REQ-08 | RSK-08 | GitHub Actions | Artifacts publicados en los runs 48464955537 y 48466660107; el negativo conserva `integration/jest-results.json`; resiliencia genera JSON local | Remoto previo verificado; artifact remoto de resiliencia pendiente |
| CI-03 Perfiles k6 condicionados | REQ-05, REQ-06 | RSK-07, RSK-08 | GitHub Actions | Run 48464955537: Smoke y Load exitosos; Stress/Spike se reservan al dispatch manual | PASS remoto verificado |
| CI-04 Gate de resiliencia | REQ-02, REQ-06 | RSK-03, RSK-08 | GitHub Actions | Nuevo paso secuencial `npm run test:resilience`, evidencia bajo `resilience/`; 5/5 local | Implementado; ejecución remota pendiente |
| CI-05 Propagación de fallos de Provider | REQ-06 | RSK-08 | GitHub Actions | Pasos con `tee` ejecutan `shell: bash` y `set -euo pipefail`; test controlado: exit 0 sin pipefail y exit 1 con pipefail | PASS local; evidencia `08-final-corrections/run-2026-12-10/ci/tee-pipefail-test.txt`; run remoto pendiente |

## Cobertura de requisitos

| Requisito | Riesgos cubiertos | Casos asociados |
|---|---|---|
| REQ-01 | RSK-01–RSK-08 | Test Strategy, revisión y gates |
| REQ-02 | RSK-01, RSK-02, RSK-03, RSK-04, RSK-06 | INT-01 a INT-06 |
| REQ-03 | RSK-01, RSK-03, RSK-06 | CTR-01 a CTR-05; CTR-05 modela GET positivo seguido de POST 404 y no confirma una reserva |
| REQ-04 | RSK-01, RSK-04, RSK-05 | UI-01 a UI-05 |
| REQ-05 | RSK-07 | PERF-01 a PERF-04 |
| REQ-06 | RSK-08 | CI-01, CI-02 |
| REQ-07 | RSK-01–RSK-08 | Matriz y resultados asociados |
| REQ-08 | RSK-05, RSK-07, RSK-08 | README, reportes, evidencias y presentación |

## Reejecución final de suites — 2026-12-10

| Comando | Resultado | Evidencia actual |
|---|---|---|
| `npm.cmd run validate` | PASS | `qa-deliverables/08-final-corrections/run-2026-12-10/validate.log` |
| `npm.cmd run test:integration` | PASS, 6/6 | `.../integration/jest-results.json` |
| `npm.cmd run test:contract` | PASS, Consumer 5/5; Provider 7 interacciones | `.../contracts/consumer-results.txt`, `.../contracts/provider-verification.txt` y `.../contracts/pacts/Booking API-Inventory API.json` |
| `npm.cmd run test:ui` | PASS, 5/5 | `.../ui/results.json` y `.../ui/html-report/` |
| `npm.cmd run test:resilience` | PASS como suite de caracterización, 5/5; DEF-001 sigue abierto | `.../resilience/jest-results.json` y `.../resilience/resilience-observations.json` |

