# Plan y resultados de pruebas de contrato

## Objetivo y límites

Las pruebas validan el contrato entre Booking API (consumidor) e Inventory API (proveedor), no la persistencia ni los efectos completos de una reserva. Los escenarios Consumer ejecutan el proceso Booking real contra un mock server Pact; las solicitudes HTTP esperadas se derivan de la implementación `src/booking.js`. Provider verification reproduce el JSON Pact contra Inventory API real.

## Casos

| ID | Interacción consumer observada | Validación | Resultado |
|---|---|---|---|
| CTR-01 | GET disponibilidad R101 y POST reserva R101 | GET 200, campos/tipos disponibles; POST 200 y payload HELD | PASS |
| CTR-02 | GET disponibilidad de CONTRACT-MISSING | 404 con objeto `error`, código y mensaje | PASS |
| CTR-03 | GET R102 disponible seguido de POST reserva R102 | GET 200; POST 409 ROOM_UNAVAILABLE y error estructurado | PASS |
| CTR-04 | GET disponibilidad y POST reserva exitosa para R102 | POST 200, roomId, reserved boolean/status | PASS |
| CTR-05 | Booking consulta R101 y luego intenta reservarla | GET 200 disponible; POST 404 `ROOM_NOT_FOUND`; Booking propaga el error y no registra reserva | PASS Consumer y Provider |

CTR-05 representa un cambio de estado hipotético entre dos solicitudes, no una observación de producción: Booking recibe primero disponibilidad positiva y después un 404 al reservar. Consumer Pact usa el proceso Booking real y un mock; comprueba el 404 estructurado y que `GET /bookings` permanece vacío. Para verificar el proveedor, el estado Pact retira R101 del fixture en memoria antes de llamar por HTTP a la ruta real `POST /rooms/R101/reserve`. No se añade endpoint y no se modifica la lógica de negocio.

## Consumer-driven execution

- Ejecutado con el runner integrado `node:test` de Node.js, no Jest; Pact 16.5.0 usa una dependencia ESM que el runtime CommonJS de Jest no pudo cargar sin transformar.
- Booking API se ejecuta en puerto aislado 4202.
- `INVENTORY_URL` apunta al mock server generado por Pact.
- Las pruebas hacen POST a Booking API y verifican status y body devuelto.
- Pact verifica que las solicitudes de Booking coinciden con método y path contractuales.
- El mock server se crea y destruye por interacción.

## Provider verification

- La app Express real de Inventory API se ejecuta por HTTP en puerto aislado 4301.
- Servidor local de estado de proveedor usa 4302.
- El callback repone los datos in-memory antes de cada interacción. Para CTR-05, el fixture de proveedor retira R101 antes de la llamada POST para validar la rama real de 404.
- La condición de conflicto se prepara mediante un POST real a `/rooms/R102/reserve`.
- Se verifican 7 interacciones HTTP únicas del pacto. Las consultas GET de R101 y R102 se comparten entre los casos que las usan.

## Comprobación negativa

Se generó una copia temporal del contrato en el directorio temporal del sistema, alterando un status esperado de 200 a 201. Provider verification observó HTTP 200 real y rechazó la incompatibilidad (`StatusMismatch`). El archivo temporal se elimina al completar el comando; no se cambia código de negocio ni el contrato generado.

## Evidencia

- Consumer runner output: `consumer-results.txt`.
- Contrato Pact: `pacts/Booking API-Inventory API.json`.
- Provider y comprobación negativa: `provider-verification.txt`.
- Regresión integración Jest JSON: `../02-integration/jest-results.json`.
- Reejecución final sin sobrescribir evidencia histórica: `../08-final-corrections/run-2026-12-10/contracts/`.

El entorno local fue Node.js 22.20.0. La versión de Pact instalada declara Node.js `>=20`, aunque no se ejecutó el flujo bajo Node.js 20 durante esta fase. El provider verifier emite una advertencia deprecada `DEP0060` desde una dependencia interna; no afectó el resultado de las verificaciones.
