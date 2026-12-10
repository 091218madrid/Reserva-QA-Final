# Plan y resultados de pruebas de integración

## Alcance ejecutado

Las pruebas verificaron la colaboración real entre Booking API e Inventory API mediante HTTP. Los servicios se iniciaron en puertos aislados:

- Inventory API: `http://127.0.0.1:4101`
- Booking API: `http://127.0.0.1:4102`

No se utilizaron mocks de los servicios bajo prueba. Cada caso reinicia Inventory y Booking desde el estado inicial en memoria.

## Configuración

- Jest 29.
- Supertest 7.
- Node.js 22.20.0 durante la ejecución.
- Booking configurada con `INVENTORY_URL=http://127.0.0.1:4101`.
- Comprobación de salud antes de cada prueba mediante `GET /health` y espera por disponibilidad, sin esperas fijas arbitrarias.
- Reinicio controlado antes de cada caso y cierre de ambos procesos al finalizar.

## Casos

| ID | Preparación | Pasos | Resultado esperado | Resultado observado |
|---|---|---|---|---|
| INT-01 | Reinicio completo; R101 disponible | Crear reserva R101 con datos válidos; consultar Inventory y reservas | 201, CONFIRMED, R101 no disponible y una reserva | PASS |
| INT-02 | Reinicio completo; R103 no disponible | Crear reserva R103 | 409 ROOM_UNAVAILABLE y cero reservas | PASS |
| INT-03 | Reinicio completo | Crear reserva con roomId NOPE | 404 ROOM_NOT_FOUND y cero reservas | PASS |
| INT-04 | Inventory detenido | Enviar nombre vacío | 400 VALIDATION_ERROR sin invocar Inventory; cero reservas | PASS |
| INT-05 | Inventory detenido | Crear reserva R101 válida | 503 INVENTORY_SERVICE_UNAVAILABLE y cero reservas | PASS |
| INT-06 | Reinicio completo; R102 disponible | Enviar dos reservas concurrentes para R102 | Una 201, una 409, R102 no disponible y una reserva | PASS |

## Resultado de ejecución

- Comando: `npm.cmd run test:integration`
- Fecha de ejecución: 2026-12-09.
- Suites exitosas: 1.
- Suites fallidas: 0.
- Pruebas exitosas: 6.
- Pruebas fallidas: 0.
- Duración registrada: 8.499 segundos.
- Evidencia Jest: `qa-deliverables/02-integration/jest-results.json`.

Los tiempos individuales observados fueron de 268–351 ms para los casos normales y aproximadamente 3.2–3.3 segundos para los casos que detienen Inventory y reinician procesos.

## Defectos encontrados

No se encontró un defecto funcional en los seis escenarios ejecutados.

### Limitación observada

En Windows, detener un proceso Node mediante `SIGTERM` no hizo que el proceso terminara dentro del timeout utilizado. El helper ejecutó el cierre controlado y una continuación por límite de tiempo. Los casos no dependieron de este comportamiento para sus aserciones.

No se modificó la lógica de negocio.

## Comando reproducible

Desde la raíz del proyecto:

```cmd
npm.cmd run test:integration
```
