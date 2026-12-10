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
| CON-01 Disponibilidad exitosa | REQ-03 | RSK-06 | Contrato | Método, ruta y respuesta 200 compatibles | PASS — consumer y provider |
| CON-02 Habitación inexistente | REQ-03 | RSK-06 | Contrato | 404 y estructura de error compatibles | PASS — consumer y provider |
| CON-03 Conflicto al reservar | REQ-03 | RSK-01, RSK-06 | Contrato | POST de reserva y respuesta 409 compatibles | PASS — consumer y provider |
| CON-04 Reserva exitosa | REQ-03 | RSK-06 | Contrato | POST de reserva y respuesta 200 compatibles | PASS — consumer y provider |
| CON-05 Error estable del proveedor | REQ-03 | RSK-03, RSK-06 | Contrato | Campos y estructura de error compatibles | PASS — consumer y provider |
| UI-01 Pantalla y habitaciones | REQ-04 | RSK-04 | Playwright | Habitaciones visibles y estado mostrado | PASS |
| UI-02 Habitación no disponible | REQ-04 | RSK-01, RSK-04 | Playwright | R103 ausente de opciones seleccionables | PASS |
| UI-03 Reserva válida | REQ-04 | RSK-01, RSK-04 | Playwright | Confirmación visible y reserva registrada | PASS |
| UI-04 Validación incompleta | REQ-04 | RSK-04 | Playwright | Mensaje comprensible sin reserva | PASS |
| UI-05 Actualización posterior | REQ-04 | RSK-01, RSK-05 | Playwright | Habitación usada deja de estar disponible y aparece en listado | PASS |
| PERF-01 Smoke | REQ-05 | RSK-07 | k6 | 1 VU, 1 minuto; 120 requests, 2 reservas y 58 conflictos esperados | PASS |
| PERF-02 Load | REQ-05 | RSK-07 | k6 | 6 minutos, máximo 20 VUs; thresholds aprobados en consola y summary-export (`false` = no falló en k6 v2.4.0) | PASS |
| PERF-03 Stress | REQ-05 | RSK-07 | k6 | 9 minutos, máximo 60 VUs; sin errores técnicos observados | PASS — límites de datos documentados |
| PERF-04 Spike | REQ-05 | RSK-07 | k6 | 4 minutos, subida a 40 VUs en 5 s; sin errores técnicos observados | PASS — límites de datos documentados |
| RES-01 Inventory caído | REQ-02, aprobado adicional | RSK-03 | Resiliencia | Booking responde 503 y no crea reserva confirmada | Planificado |
| RES-02 Recuperación | REQ-02, aprobado adicional | RSK-03 | Resiliencia | Operación normal después de restablecer Inventory | Planificado |
| CI-01 Quality Gates | REQ-06, REQ-07 | RSK-08 | GitHub Actions | Run 48464955537: gates secuenciales en `ubuntu-24.04`, integración, Pact, UI/E2E, Smoke y Load exitosos; comprobación negativa en rama temporal pendiente | PASS remoto verificado; negativo pendiente |
| CI-02 Evidencias | REQ-06, REQ-08 | RSK-08 | GitHub Actions | Artifact `reserva360-run-48464955537-attempt-1` publicado; prueba de retención ante un gate fallido pendiente | PASS remoto verificado; negativo pendiente |
| CI-03 Perfiles k6 condicionados | REQ-05, REQ-06 | RSK-07, RSK-08 | GitHub Actions | Run 48464955537: Smoke y Load exitosos; Stress/Spike se reservan al dispatch manual | PASS remoto verificado |

## Cobertura de requisitos

| Requisito | Riesgos cubiertos | Casos asociados |
|---|---|---|
| REQ-01 | RSK-01–RSK-08 | Test Strategy, revisión y gates |
| REQ-02 | RSK-01, RSK-02, RSK-03, RSK-04, RSK-06 | INT-01 a INT-06 |
| REQ-03 | RSK-01, RSK-03, RSK-06 | CON-01 a CON-05 |
| REQ-04 | RSK-01, RSK-04, RSK-05 | UI-01 a UI-05 |
| REQ-05 | RSK-07 | PERF-01 a PERF-04 |
| REQ-06 | RSK-08 | CI-01, CI-02 |
| REQ-07 | RSK-01–RSK-08 | Matriz y resultados asociados |
| REQ-08 | RSK-05, RSK-07, RSK-08 | README, reportes, evidencias y presentación |

