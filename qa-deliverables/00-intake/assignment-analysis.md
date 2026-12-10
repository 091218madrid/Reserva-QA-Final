# Análisis del enunciado — Reserva360

## Resumen

Reserva360 es una aplicación académica distribuida formada por un frontend y gateway en el puerto 3000, Inventory API en el puerto 4001 y Booking API en el puerto 4002. Booking API valida una solicitud de reserva, consulta la disponibilidad en Inventory API y solicita la operación de reserva antes de confirmar y registrar la reserva.

El proyecto final exige una estrategia integral de QA y la automatización de pruebas de integración, contrato, interfaz de usuario y rendimiento, además de un pipeline CI/CD con Quality Gates. El objetivo no es modificar el negocio principal, sino evaluar el comportamiento real mediante herramientas reproducibles.

## Requisitos identificados

| ID | Requisito verificable |
|---|---|
| REQ-01 | Documentar Test Strategy con alcance, arquitectura, riesgos, niveles, herramientas, ambientes, datos, aislamiento, criterios, métricas y Quality Gates |
| REQ-02 | Implementar al menos cinco pruebas de integración entre Booking API e Inventory API |
| REQ-03 | Implementar al menos cinco verificaciones de contrato entre Booking API como consumidor e Inventory API como proveedor |
| REQ-04 | Implementar al menos cinco escenarios UI/E2E sobre la interfaz web |
| REQ-05 | Desarrollar una suite k6 con cuatro escenarios diferenciados: Smoke, Load, Stress y Spike |
| REQ-06 | Configurar CI/CD para PR hacia `main` y cambios integrados en `main`, con Quality Gates y artifacts |
| REQ-07 | Mantener trazabilidad entre riesgos, casos de prueba, resultados y Quality Gates |
| REQ-08 | Entregar README reproducible, evidencias, análisis de rendimiento y presentación técnica |

## Criterios obligatorios adicionales

- Integración: reserva disponible, habitación no disponible, habitación inexistente, datos inválidos y caído de Inventory API.
- Contrato: disponibilidad 200, inexistencia 404, conflicto 409, reserva exitosa 200 y estructura estable de errores.
- UI: carga y habitaciones, exclusión de habitación no disponible, reserva válida, validación comprensible y actualización visible de disponibilidad y reservas.
- k6: ejercicios representativos de consulta y creación de reservas, sin carga destructiva contra servicios compartidos o productivos.
- Thresholds de carga: `http_req_failed < 1%`, p95 GET `< 800 ms` y p95 reserva `< 1500 ms`.
- El pipeline debe fallar ante fallos de suites obligatorias o incumplimiento del smoke.

## Arquitectura y rutas relevantes

| Componente | Responsabilidad | Puerto | Comunicación observable |
|---|---|---:|---|
| Frontend + Gateway | UI y proxy de solicitudes del navegador | 3000 | Consume Inventory y Booking mediante `/api/*` |
| Inventory API | Habitaciones, disponibilidad y reserva | 4001 | No consume otros servicios |
| Booking API | Validación y registro de reservas | 4002 | Consume `/rooms/:id/availability` y `/rooms/:id/reserve` de Inventory |

### Rutas Gateway

- `GET /api/health`
- `GET /api/inventory/rooms`
- `GET /api/inventory/rooms/:id`
- `GET /api/inventory/rooms/:id/availability`
- `POST /api/inventory/rooms/:id/reserve`
- `GET /api/bookings/bookings`
- `POST /api/bookings/bookings`

## Datos iniciales

- R101: Suite Andina, disponible.
- R102: Habitación Ejecutiva, disponible.
- R103: Habitación Familiar, no disponible.
- Los datos se almacenan en memoria y se restablecen al reiniciar los servicios.
- No existe autenticación ni persistencia externa.

## Inventario de dependencias — snapshot histórico de intake

Esta sección describe el estado basal inspeccionado antes de implementar las suites QA; no representa el estado actual del proyecto.

- Node.js detectado: 22.20.0.
- `package.json` exige Node.js 20 o superior.
- Dependencia actual: Express 4.21.2.
- No existen pruebas automatizadas ni scripts de prueba.
- No existe `package-lock.json`; podrá crearse cuando se instalen las dependencias aprobadas.
- No existe pipeline ni directorio `qa-deliverables` previo.
- `npm.cmd` está disponible; no se modificó la política de ejecución de PowerShell.

## Compatibilidad aprobada

| Decisión | Compatibilidad con la arquitectura |
|---|---|
| Jest + Supertest | Compatibles con APIs Express y escenarios HTTP reales iniciados en puertos controlados |
| Pact | Compatible con el par real Booking API consumidor / Inventory API proveedor |
| Playwright | Compatible con UI estática servida por Gateway en el puerto 3000 |
| k6 | Compatible con endpoints HTTP reales y no requiere cambios de arquitectura |
| GitHub Actions | Compatible con proyectos Node.js; requiere scripts reproducibles agregados posteriormente |
| Reinicio controlado | Compatible con el almacenamiento exclusivo en memoria |

## Supuestos

- Las pruebas se ejecutarán en un entorno local o dedicado, nunca contra servicios compartidos o productivos.
- Los datos sintéticos no representan datos personales reales.
- Los thresholds aceptados son objetivos académicos de laboratorio.
- Los scripts e instalaciones se agregarán sin modificar las rutas o reglas de negocio actuales.

## Decisiones cerradas durante la implementación

- Pact se implementó con versiones fijadas en el lockfile y los contratos se guardan bajo `tests/contract/pacts/`; las suites Consumer y Provider se ejecutan por separado y en conjunto.
- Las suites levantan servicios reales en puertos aislados; la estrategia de arranque, readiness y cierre está automatizada en los runners de prueba y CI.
- GitHub Actions usa `ubuntu-24.04` e instala Chromium mediante Playwright. La configuración conserva Chrome local como alternativa de ejecución en Windows.
- Los reportes k6, resultados Jest/Pact, reportes Playwright y evidencias de resiliencia se almacenan bajo rutas versionadas por fase o por run; el workflow los publica como artifacts.
- El workflow contempla integración, contrato, UI/E2E, resiliencia y perfiles k6 condicionados. La versión definitiva se ejecutó en GitHub Actions en el run [48471572951](https://github.com/091218madrid/Reserva-QA-Final/actions/runs/48471572951), con conclusión `success`.

## Cuestiones pendientes

- La ejecución remota del workflow actualizado (incluidos resiliencia y `pipefail`) todavía requiere un run de GitHub Actions.
- No se ha identificado una presentación o grabación separada; si la rúbrica exige ese artefacto, queda pendiente de entrega.

## Estado basal observado

Se observaron respuestas HTTP exitosas en las comprobaciones de lectura del Gateway, Inventory y Booking, incluyendo salud, habitaciones, disponibilidad y listado de reservas. No se ejecutaron pruebas negativas ni de mutación en esa fase. No se conservarán resultados como pruebas automatizadas ni como evidencia formal hasta ejecutar suites reproducibles.
