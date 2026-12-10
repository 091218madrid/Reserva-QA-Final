# Informe de rendimiento — Reserva360

## Objetivos

Evaluar consultas de habitaciones y solicitudes de reserva a través del Gateway real, observar respuesta y throughput bajo los perfiles aprobados, y comprobar los thresholds del escenario Load. Las ejecuciones son mediciones locales de laboratorio, no una certificación de capacidad productiva.

## Metodología y alcance

- k6 v2.4.0 ejecutó cuatro scripts independientes.
- Todos los requests de medición fueron a `GET /api/inventory/rooms` y `POST /api/bookings/bookings`.
- El Gateway encaminó al Inventory y Booking reales; no se usaron mocks.
- Cada runner inició procesos nuevos de Inventory, Booking y Gateway antes de su escenario y los cerró al terminar.
- Los servicios usaron los puertos aislados 4601, 4602 y 4600.
- El modelo es closed-loop: cada VU lee habitaciones, intenta reservar y espera un segundo antes de repetir.
- `http_req_duration`, `http_req_failed`, `http_reqs`, `checks`, VUs y percentiles se conservaron en cada summary JSON y salida de consola.
- `get_rooms_duration` y `booking_duration`, etiquetados con `operation`, aíslan las latencias de GET y POST.

## Entorno de ejecución

| Propiedad | Valor observado |
|---|---|
| SO | Windows 10 Pro, 10.0.19045, build 19045 |
| CPU | Intel Core i7-8700, 6 cores / 12 logical processors |
| RAM | 15.9 GB |
| Node.js | v22.20.0 |
| npm | 10.9.3 |
| k6 | v2.4.0, windows/amd64 |
| Destino | localhost; Gateway 4600, Inventory 4601, Booking 4602 |

No se recolectaron métricas del sistema operativo por intervalo ni se controló la actividad concurrente de otros procesos. Los resultados reflejan el host completo tal como estaba durante las pruebas.

k6 ya estaba instalado en `C:\Program Files\k6\k6.exe`; no se instaló ni modificó durante esta fase.

## Perfiles de carga

| ID | Perfil | Etapas configuradas | Duración |
|---|---|---|---:|
| PERF-01 | Smoke | 1 VU constante | 1 min |
| PERF-02 | Load | 1→5 en 1 min; 5→20 en 2 min; 20 constantes en 3 min | 6 min |
| PERF-03 | Stress | 1→10 en 1 min; 10→20→40→60 en rampas de 2 min; 60 constantes 2 min | 9 min |
| PERF-04 | Spike | 1 VU durante 55 s; subida 1→40 en 5 s; 40 durante 2 min; descenso y reposo hasta completar 4 min | 4 min |

Las duraciones configuradas suman exactamente 20 minutos. En Smoke una iteración quedó interrumpida al alcanzar el final de la ventana (`gracefulStop: 0s`); sus requests completados sí están incluidos en las métricas.

## Estrategia de datos y clasificación de respuestas

El inventario inicia sólo con R101 y R102 disponibles; R103 ya está no disponible. El script alterna entre R101 y R102. Como el estado se mantiene en memoria y la habitación se reserva una sola vez, cada escenario puede producir como máximo dos reservas exitosas. Las solicitudes posteriores reciben HTTP 409 `ROOM_UNAVAILABLE`. Cada escenario se reinició para volver al estado inicial.

k6 marca HTTP 200, 201 y 409 como estados esperados para que el 409 funcional no infle `http_req_failed`. La clasificación no considera cualquier 409 correcto: Booking debe devolver `error.code=ROOM_UNAVAILABLE`; cualquier otro estado/código incumple el check y suma a `unexpected_response_rate` y `technical_errors`. La consulta GET debe responder 200 con una lista de habitaciones.

## Resultados por escenario

Latencias en milisegundos. P95/P99 corresponden a métricas separadas de GET rooms y POST booking.

| ID | Duración / VUs máximos | HTTP requests (req/s) | GET p95 / p99 | Booking p95 / p99 | HTTP failed | Checks | Reservas 201 | Rechazos 409 funcionales | Errores técnicos |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| PERF-01 Smoke | 1 min / 1 | 120 (2.00) | 8.11 / 19.83 | 12.54 / 51.85 | 0% | 120/120 | 2 | 58 | 0 |
| PERF-02 Load | 6 min / 20 | 10,314 (28.65) | 6.86 / 10.55 | 9.98 / 13.50 | 0% | 10,314/10,314 | 2 | 5,155 | 0 |
| PERF-03 Stress | 9 min / 60 | 37,220 (68.93) | 8.99 / 15.35 | 9.35 / 13.69 | 0% | 37,220/37,220 | 2 | 18,608 | 0 |
| PERF-04 Spike | 4 min / 40 | 10,190 (42.46) | 8.96 / 14.40 | 9.59 / 13.62 | 0% | 10,190/10,190 | 2 | 5,093 | 0 |

No se observó ninguna reserva exitosa sostenida: cada perfil confirmó dos reservas y la gran mayoría de solicitudes de reserva posteriores fueron rechazos funcionales esperados. En consecuencia, los percentiles de `booking_duration` describen principalmente la respuesta al conflicto 409 después de agotar el inventario; no representan una carga sostenida de reservas exitosas.

## Thresholds Load

| Threshold obligatorio | Medición | Resultado |
|---|---:|---|
| `http_req_failed < 1%` | 0.00% | PASS |
| p95 GET `< 800 ms` | 6.86 ms | PASS |
| p95 reserva `< 1500 ms` | 9.98 ms | PASS |
| Checks de negocio | 100%, 10,314/10,314 | PASS |

La consola de k6 marcó los cinco thresholds configurados como aprobados y el proceso terminó con código 0. En k6 v2.4.0, las banderas del `summary-export` reflejan `LastFailed`, no `passed`: el código del umbral establece `LastFailed = !passes`. Por ello, `false` significa que el threshold no falló y `true` señala incumplimiento. Una comprobación local aislada confirmó que el caso aprobado exporta `false` y termina con código 0, mientras un caso fallido exporta `true` y termina con código 99. Los JSON originales se conservan sin cambios.

La evaluación numérica y la interpretación correcta de las banderas se registran en `load-threshold-evaluation.json` y `k6-threshold-semantics.json`. Referencias: [implementación de k6 v2.4.0](https://github.com/grafana/k6/blob/v2.4.0/metrics/thresholds.go) y [documentación oficial de thresholds](https://grafana.com/docs/k6/latest/using-k6/thresholds/).

## Hallazgos y análisis

- En este host y con este flujo local, las latencias p95 quedaron muy por debajo de los umbrales de laboratorio, hasta 60 VUs.
- No hubo errores HTTP inesperados, errores técnicos de Booking ni checks fallidos en las cuatro ejecuciones.
- El porcentaje alto de conflictos no es una tasa de falla: es consecuencia directa de las dos habitaciones disponibles y queda contabilizado en una métrica separada.
- El máximo de carga produjo 68.93 requests/s agregados en Stress; al ser un modelo closed-loop con un segundo de espera por VU, no equivale a una tasa abierta de llegada.
- No hay base de datos, instrumentación interna ni medición de CPU/memoria por escenario. No puede atribuirse un cuello de botella a un componente específico ni extrapolar estos resultados a producción.
- Los resúmenes raw de k6 incluyen `http_req_duration` y los Trend específicos; las salidas de consola contienen checks, contadores y VUs. Archivos individuales: `*-summary.json` y `*-console.txt`.

## Limitaciones

1. Sólo dos habitaciones pueden aceptar una reserva por escenario, lo que agota rápidamente la ruta de éxito.
2. No se midió una secuencia sostenida de reservas exitosas ni se creó un endpoint de reinicio artificial.
3. Las llamadas internas Booking→Inventory se incluyen en el tiempo del POST visto por k6, pero no se reportan como requests k6 separados.
4. El entorno es Windows local; estas pruebas no se ejecutaron en Ubuntu. La ejecución Ubuntu queda para CI/CD.

## Conclusiones y recomendaciones

Los cuatro escenarios completos finalizaron sin errores técnicos observados. Load cumple los tres thresholds aprobados según la evaluación de consola de k6 y los valores medidos. Los resultados sólo respaldan el comportamiento de consulta y respuesta de reserva/conflicto sobre esta aplicación académica en este host.

Para estimar capacidad de reservas exitosas se necesitaría una estrategia de datos autorizada que permita reponer inventario sin falsear el comportamiento. Para investigar capacidad productiva también se requerirían un entorno dedicado representativo y métricas de recursos por servicio. Ninguna de esas capacidades se agregó en esta fase.

## Comandos

```cmd
npm.cmd run perf:smoke
npm.cmd run perf:load
npm.cmd run perf:stress
npm.cmd run perf:spike
```

En cada ejecución, el runner reinicia los procesos y escribe `*-summary.json` y `*-console.txt`. El host debe tener k6 instalado; en GitHub Actions Ubuntu deberá instalarse k6 mediante el paquete oficial de Grafana antes de invocar los mismos scripts npm.
