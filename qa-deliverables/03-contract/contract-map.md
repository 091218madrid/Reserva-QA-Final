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
| CTR-05 | GET | `/rooms/ERROR-CONTRACT/availability` | Sin body ni query | 404; matcher verifica estructura/tipos de `error` | Recurso ausente |

CTR-03 modela la carrera permitida por el flujo real: la disponibilidad responde disponible y la solicitud de reserva posterior produce conflicto. La verificación del proveedor reinicia Inventory para cada interacción y, para el POST de conflicto, prepara R102 mediante la ruta real de reserva. Las pruebas consumer comparten la interacción GET de R102 y el JSON Pact contiene una sola definición de esa solicitud idéntica.

CTR-05 usa un error 404 real de Inventory. La API base no tiene un endpoint que genere un error 5xx de proveedor; no se inventa uno.

## Resultados observados

- Consumer: 5/5 casos PASS.
- Provider: 7/7 interacciones HTTP únicas del archivo Pact PASS contra Inventory real. La consulta de disponibilidad R102 se comparte entre CTR-03 y CTR-04.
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
