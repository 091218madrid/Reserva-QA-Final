# Informe de resiliencia y recuperación

## Alcance y seguridad

La suite usa Booking API e Inventory API reales, iniciadas localmente en los puertos aislados 4702 y 4701. Detiene sólo el proceso de Inventory mediante `SIGTERM`, espera su terminación y lo vuelve a iniciar. Booking permanece en ejecución. La readiness se comprueba por `GET /health` con un límite de 10 segundos; no se usan pausas fijas ni reintentos de reserva. Los procesos se limpian al finalizar, con `SIGKILL` sólo como fallback de cierre.

No se ejecutaron fallos contra servicios remotos o productivos y no se modificó lógica de negocio.

## Hipótesis y matriz de escenarios

| Caso | Hipótesis / acción | Señal observada | Resultado |
|---|---|---|---|
| RES-01 | Ambos servicios sanos antes de la inyección; realizar una reserva de R101 | Health 200, reserva HTTP 201, R101 pasa a no disponible | PASS |
| RES-02 | Detener Inventory sin reiniciar Booking | Inventory termina por SIGTERM; Booking mantiene el mismo PID y sigue activo | PASS |
| RES-03 | Intentar reservar R102 durante la caída | Booking devuelve 503 `INVENTORY_SERVICE_UNAVAILABLE`; el número y contenido de reservas no cambia | PASS |
| RES-04 | Reiniciar Inventory y no reiniciar Booking | Inventory vuelve a health 200; Booking reserva R102 con HTTP 201 | PASS |
| RES-05 | Comparar reservas y disponibilidad tras recuperación | R102 queda consistente; R101 vuelve a disponible en Inventory mientras su reserva confirmada sigue en Booking | PASS como caracterización; FAIL del criterio funcional de consistencia — DEF-001 |

## Resultados observados

Ejecución local del 2026-12-10 en Windows, Node.js 22.20.0 y npm 10.9.3:

- Jest: **5/5 casos aprobados**, sin handles abiertos tras el cierre.
- Antes de la caída, Booking confirmó B0001 para R101 e Inventory la marcó no disponible.
- Durante la interrupción, Booking respondió 503 y conservó el único registro previo: 1 reserva antes y después del intento fallido.
- Inventory volvió a health 200 en **198.99 ms** desde que se inició el nuevo proceso; desde que empezó la interrupción transcurrieron **214.03 ms**.
- Booking conservó el PID `11332` y completó B0002 para R102 con HTTP 201 sin reiniciarse.
- Después de recuperar: Inventory informa R101 disponible y R102 no disponible; Booking mantiene B0001/R101 y B0002/R102 como `CONFIRMED`.

### Reejecución de cierre

La suite se volvió a ejecutar junto con las regresiones el 2026-12-10. Jest aprobó 5/5 casos; Inventory estuvo listo en 260.08 ms desde su arranque y 277.28 ms desde el inicio de la interrupción. RES-05 volvió a observar la misma divergencia. Esa evidencia está en `../08-final-corrections/run-2026-12-10/resilience/`.

### Comprobación previa al commit

Se volvió a ejecutar `npm.cmd run test:resilience` al preparar la publicación definitiva. Jest aprobó 5/5; Inventory estuvo listo en 213.95 ms desde el arranque y 228.21 ms desde el inicio de la interrupción. Booking mantuvo su PID. La evidencia JSON actualizada está en `local/`; RES-05 volvió a observar la misma divergencia.

## Hallazgo

**DEF-001 — inventario inconsistente después de reiniciar Inventory API.** El estado de habitaciones vive en memoria. Al reiniciar el proceso, R101 vuelve a disponible aunque Booking mantiene B0001 como reserva confirmada. La inconsistencia está observada; que una solicitud posterior genere una segunda reserva es un impacto potencial y no se probó. El defecto está clasificado como severidad Alta, prioridad P1 antes de uso productivo. No se corrigió porque la persistencia está fuera del alcance de esta fase y no se autorizó modificar la lógica de negocio. El [registro formal](./DEF-001.md) incluye pasos, esperado, observado e impacto.

RES-05 pasa únicamente como prueba de caracterización: su propósito es detectar y registrar el comportamiento actual. El criterio funcional de consistencia posterior a la recuperación no pasa. La reserva nueva de R102 sí quedó reflejada correctamente.

## Regresión y pipeline

- Integración: 6/6 aprobadas con la aserción original HTTP 201 restaurada.
- Contratos: Consumer 5/5; Provider 7 interacciones. La comprobación negativa Pact existente detectó la incompatibilidad controlada esperada.
- UI/E2E: 5/5 aprobadas.
- Validación JavaScript: 23 archivos válidos.
- Se añadió `npm run test:resilience` como paso secuencial del workflow después de integración. No reemplaza ni debilita los gates existentes.
- El paso de resiliencia se ejecutó satisfactoriamente en GitHub Actions, run [48471572951](https://github.com/091218madrid/Reserva-QA-Final/actions/runs/48471572951). La rama `main` contiene el commit `b24162e395be525ba9ee804d5c601f3a0b21cf6d`.

## Evidencias y reproducción

Desde la raíz del proyecto:

```text
npm.cmd run test:resilience
npm.cmd run test:integration
npm.cmd run test:contract
npm.cmd run test:ui
```

Resultados JSON de esta fase:

- `qa-deliverables/07-resilience/local/jest-results.json`
- `qa-deliverables/07-resilience/local/resilience-observations.json`
- `qa-deliverables/07-resilience/precheck-integration/integration/jest-results.json`
- `qa-deliverables/07-resilience/regression/integration/jest-results.json`
- `qa-deliverables/07-resilience/regression/contracts/`
- `qa-deliverables/07-resilience/regression/ui/`

El tiempo de recuperación es una medición puntual del equipo local, no un threshold ni una garantía de disponibilidad. La prueba no valida timeout, retry, backoff, circuit breaker, persistencia durable ni recuperación ante pérdida de Booking.
