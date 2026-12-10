# Mapa de contratos — Booking API / Inventory API

## Relación

| Rol | Servicio | Evidencia |
|---|---|---|
| Consumidor | Booking API | `src/booking.js` realiza GET de disponibilidad y POST de reserva |
| Proveedor | Inventory API | `src/inventory.js` expone disponibilidad y reserva |
| Contrato Pact | `Booking API` → `Inventory API` | `pacts/Booking API-Inventory API.json` |

El consumidor de las pruebas es el proceso real Booking API, iniciado con `INVENTORY_URL` apuntando a Pact mock server. Pact observa sus solicitudes reales; las pruebas no fabrican directamente las solicitudes al proveedor.

Se fijó `@pact-foundation/pact` 16.5.0, compatible con `node >=20`, para respetar el mínimo declarado por el proyecto. El consumer suite usa el runner nativo `node:test`: Pact 16 carga correctamente en Node, pero una primera validación observó que la dependencia ESM del paquete no puede cargarse desde el runtime CommonJS de Jest sin transformación adicional. Jest se mantiene para la suite de integración.

## Interacciones del archivo Pact

| ID/uso | Método | Ruta | Request | Response contractual | Estado proveedor |
|---|---|---|---|---|---|
| CTR-01 | GET | `/rooms/R101/availability` | Sin body ni query | 200; `roomId` string, `available` boolean, `checkedAt` datetime | R101 disponible |
| CTR-01 | POST | `/rooms/R101/reserve` | Sin body | 200; `roomId`, `reserved: true`, `status: HELD` | R101 disponible |
| CTR-02 | GET | `/rooms/CONTRACT-MISSING/availability` | Sin body ni query | 404; `error.code`, `error.message` | Recurso ausente |
| CTR-03 | GET | `/rooms/R102/availability` | Sin body ni query | 200 disponibilidad | R102 disponible |
| CTR-03 | POST | `/rooms/R102/reserve` | Sin body | 409; error `ROOM_UNAVAILABLE` | R102 reservado en setup |
| CTR-04 | GET | `/rooms/R102/availability` | Sin body ni query | 200 disponibilidad | R102 disponible |
| CTR-04 | POST | `/rooms/R102/reserve` | Sin body | 200; reserva `HELD` | R102 disponible |
| CTR-05 | GET | `/rooms/R101/availability` | Sin body ni query | 200; `available: true` | R101 presente y disponible |
| CTR-05 | POST | `/rooms/R101/reserve` | Sin body | 404; `ROOM_NOT_FOUND` y estructura de error | Estado Pact retira R101 tras la consulta |

CTR-03 modela la carrera permitida por el flujo real: la disponibilidad responde disponible y la solicitud de reserva posterior produce conflicto. La verificación del proveedor restaura los datos para cada interacción y, para el POST de conflicto, prepara R102 mediante la ruta real de reserva. Las pruebas consumer comparten las interacciones GET idénticas y Pact las representa una sola vez.

CTR-05 es una interacción contractual hipotética de cambio de estado: Booking recibe HTTP 200 para la disponibilidad de R101 y, en la solicitud POST posterior, recibe HTTP 404 `ROOM_NOT_FOUND`. El consumer ejecuta Booking real contra un mock Pact y comprueba que propaga el error sin agregar una reserva. En Provider verification, el estado Pact quita R101 de la colección de prueba en memoria y llama por HTTP a la ruta real `POST /rooms/R101/reserve`; no se agrega endpoint ni se afirma que esta transición se haya observado en producción. La colección se inyecta al crear la app Express real con `createInventoryApp`.

El proyecto no dispone de una API de eliminación de habitaciones: esta secuencia es una hipótesis contractual de cambio de estado entre solicitudes, no un defecto observado en producción ni una capacidad actual de mutación externa.

## Resultados observados

- Consumer: 5/5 casos PASS.
- En la corrección final: Consumer 5/5 y Provider 7/7 interacciones HTTP únicas PASS; CTR-05 devuelve 404 y Booking deja el listado de reservas vacío.
- La interacción GET R101 se comparte entre CTR-01 y CTR-05; la consulta GET R102 se comparte entre CTR-03 y CTR-04.
- Compatibilidad negativa: Pact rechazó el status contractual alterado de 201 frente al 200 del proveedor.
- Regresión integración: 6/6 PASS después de instalar Pact 16.5.0.
- Node.js 20: compatibilidad declarada por engines de Pact, pero no ejecutada localmente; el entorno disponible fue Node.js 22.20.0.

## Reproducir

```cmd
npm.cmd run test:contract:consumer
npm.cmd run test:contract:provider
npm.cmd run test:contract
```

Los puertos usados por esta fase son 4202 para Booking consumer, 4301 para Inventory provider y 4302 para el endpoint local de preparación de estado. Pact asigna dinámicamente el puerto del mock provider.

La evidencia de la corrección del 2026-12-10 se conserva separada de las evidencias históricas en `qa-deliverables/08-final-corrections/run-2026-12-10/contracts/`.
