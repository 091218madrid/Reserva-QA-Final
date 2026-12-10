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
| CTR-05 | GET disponibilidad de ERROR-CONTRACT | 404, matcher Pact comprueba estructura/tipos del error | PASS |

CTR-05 usa una respuesta 404 que Inventory realmente proporciona. No se simula un error HTTP 5xx porque no existe una ruta del proveedor que lo produzca.

## Consumer-driven execution

- Ejecutado con el runner integrado `node:test` de Node.js, no Jest; Pact 16.5.0 usa una dependencia ESM que el runtime CommonJS de Jest no pudo cargar sin transformar.
- Booking API se ejecuta en puerto aislado 4202.
- `INVENTORY_URL` apunta al mock server generado por Pact.
- Las pruebas hacen POST a Booking API y verifican status y body devuelto.
- Pact verifica que las solicitudes de Booking coinciden con método y path contractuales.
- El mock server se crea y destruye por interacción.

## Provider verification

- Inventory API real se ejecuta en puerto aislado 4301.
- Servidor local de estado de proveedor usa 4302.
- El callback reinicia Inventory antes de cada interacción para recuperar datos in-memory.
- La condición de conflicto se prepara mediante un POST real a `/rooms/R102/reserve`.
- Se verifican las 7 interacciones HTTP únicas del pacto. La consulta GET de R102 es común a CTR-03 y CTR-04 y Pact la representa una sola vez.

## Comprobación negativa

Se generó una copia temporal del contrato en el directorio temporal del sistema, alterando un status esperado de 200 a 201. Provider verification observó HTTP 200 real y rechazó la incompatibilidad (`StatusMismatch`). El archivo temporal se elimina al completar el comando; no se cambia código de negocio ni el contrato generado.

## Evidencia

- Consumer runner output: `consumer-results.txt`.
- Contrato Pact: `pacts/Booking API-Inventory API.json`.
- Provider y comprobación negativa: `provider-verification.txt`.
- Regresión integración Jest JSON: `../02-integration/jest-results.json`.

El entorno local fue Node.js 22.20.0. La versión de Pact instalada declara Node.js `>=20`, aunque no se ejecutó el flujo bajo Node.js 20 durante esta fase. El provider verifier emite una advertencia deprecada `DEP0060` desde una dependencia interna; no afectó el resultado de las verificaciones.
