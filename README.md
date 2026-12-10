# Reserva360 – Aplicación base del proyecto final

Aplicación académica funcional con estrategia QA, suites automatizadas y pipeline de GitHub Actions como parte del proyecto final. Es una base de laboratorio, no un sistema productivo.

## Arquitectura
- Frontend + Gateway: `http://localhost:3000`
- Inventory API: `http://localhost:4001`
- Booking API: `http://localhost:4002`
- Booking API consume Inventory API para comprobar y reservar la habitación.
- Gateway enruta las llamadas del navegador a los dos servicios.

## Requisitos
- Node.js 20 o superior
- npm

## Ejecución
```bash
npm install
npm start
```
Abrir http://localhost:3000

El comando inicia los tres procesos. Detener con Ctrl+C.

## Endpoints

### Inventory API (puerto 4001)
| Método | Endpoint | Comportamiento |
|---|---|---|
| GET | `/health` | Estado del servicio |
| GET | `/rooms` | Lista habitaciones |
| GET | `/rooms/:id` | Detalle; 404 si no existe |
| GET | `/rooms/:id/availability` | Disponibilidad |
| POST | `/rooms/:id/reserve` | Marca habitación como no disponible; 409 si ya no está disponible |

### Booking API (puerto 4002)
| Método | Endpoint | Comportamiento |
|---|---|---|
| GET | `/health` | Estado del servicio |
| GET | `/bookings` | Lista reservas |
| POST | `/bookings` | Valida datos, consulta Inventory y solicita reservar |

Ejemplo de creación:
```json
{
  "customerName": "Ana Pérez",
  "roomId": "R101",
  "nights": 2
}
```
Respuesta exitosa: HTTP 201 con `data` y una reserva `CONFIRMED`.
Errores esperados: HTTP 400 `VALIDATION_ERROR`; HTTP 404 `ROOM_NOT_FOUND`; HTTP 409 `ROOM_UNAVAILABLE`; HTTP 503 `INVENTORY_SERVICE_UNAVAILABLE`.

### Gateway (puerto 3000)
- `GET /api/inventory/rooms`
- `GET /api/inventory/rooms/:id`
- `GET /api/inventory/rooms/:id/availability`
- `POST /api/inventory/rooms/:id/reserve`
- `GET /api/bookings/bookings`
- `POST /api/bookings/bookings`
- `GET /api/health`

## Datos iniciales
- R101 – Suite Andina – disponible
- R102 – Habitación Ejecutiva – disponible
- R103 – Habitación Familiar – no disponible

Los datos son en memoria y se reinician al reiniciar los procesos. La aplicación es una base de laboratorio, no un sistema productivo.

## Responsabilidad del equipo
El equipo debe crear desde cero:
1. Test Strategy.
2. Al menos 5 pruebas de integración.
3. Al menos 5 pruebas de contrato entre Booking API e Inventory API.
4. Al menos 5 pruebas UI.
5. Suite de rendimiento k6 con escenarios, thresholds e informe.
6. Pipeline CI/CD con Quality Gates y evidencias.

Se permite usar Playwright, Pact, Jest/Vitest, Supertest, k6 y GitHub Actions, u otras herramientas justificadas.

## QA automatizado y CI/CD

El workflow [ci-cd.yml](.github/workflows/ci-cd.yml) se ejecuta en pull requests dirigidos a `main`, en push a `main` y manualmente desde GitHub Actions. Usa Ubuntu, Node.js 22, `npm ci`, Chromium de Playwright y k6 2.4.0. Ejecuta validación JavaScript, integración, contratos Pact, UI/E2E y k6 Smoke. Load se añade en push a `main`; Stress y Spike se seleccionan al lanzar el workflow manualmente. Cualquier fallo de una etapa obligatoria bloquea las etapas siguientes y deja el job fallido.

Los reportes de una ejecución remota se publican como artifact `reserva360-run-<run_id>-attempt-<attempt>`. El directorio es único por run y attempt; no reutiliza evidencias del checkout ni altera las evidencias locales existentes. Los datos se aíslan mediante procesos y puertos reservados por cada suite. No se configura despliegue.

### Ejecución local

Requisitos: Node.js 22, Chromium instalado por Playwright y k6 2.4.0. Desde la raíz:

```bash
npm ci
npm run validate
npx playwright install chromium
npm run test:integration
npm run test:contract:consumer
npm run test:contract:provider
npm run test:ui
npm run perf:smoke
```

En Windows PowerShell, usa `npm.cmd` y `npx.cmd` si la política de ejecución bloquea los shims `.ps1`. Para emular las rutas de carga no obligatorias en CI:

```bash
npm run perf:load
npm run perf:stress
npm run perf:spike
```

Cada perfil k6 reinicia servicios reales. Las respuestas HTTP 409 sólo se consideran rechazos funcionales cuando el cuerpo reporta `ROOM_UNAVAILABLE`; errores de transporte, códigos inesperados y errores distintos permanecen como fallos/checks inesperados.

### Subir el proyecto y ejecutar GitHub Actions

1. Crea un repositorio GitHub vacío, sin README inicial. El primer push crea `main`; si GitHub elige otra rama predeterminada, cámbiala a `main` en **Settings → Branches**.
2. Desde esta carpeta, inicializa y conecta el repositorio (sustituye el remoto por el URL real):

```bash
git init -b main
git add .
git commit -m "Add Reserva360 QA suites and CI workflow"
git remote add origin https://github.com/<OWNER>/<REPOSITORY>.git
git push -u origin main
```

3. En **Actions**, permite los workflows si GitHub lo solicita. Para impedir merge cuando falle CI, crea una regla/ruleset para `main` que requiera el check `Quality gates`. El push a `main` inicia CI y, si las suites anteriores pasan, ejecuta también Load.
4. Para una PR, crea una rama, súbela y abre una pull request con destino `main`; la suite obligatoria y Smoke se ejecutan sin Load.
5. Para Stress o Spike, ve a **Actions → Reserva360 CI → Run workflow**, selecciona la rama y el perfil extendido. El pipeline ejecuta primero las suites requeridas y Smoke.
6. Al finalizar, abre **Artifacts** en el run y descarga `reserva360-run-<run_id>-attempt-<attempt>`. Incluye contexto del run y sólo los resultados generados por ese run.

### Evidencia controlada de fallo

La comprobación negativa se debe hacer en una rama temporal, nunca en `main`: parte de `main`, cambia temporalmente una expectativa de un caso de integración para que contradiga la respuesta real, y sube esa rama. En **Actions**, lanza `workflow_dispatch` para esa rama con perfil `none`. Verifica que `Integration tests` falla, que las etapas posteriores se omiten, que el run queda en estado fallido y que el artifact contiene el resultado Jest del run. No fusiones esa rama; restaura la expectativa, comprueba el diff y elimina la rama temporal después de descargar la evidencia. La comprobación remota no se ha ejecutado todavía.
