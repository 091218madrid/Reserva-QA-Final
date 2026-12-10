# Pruebas UI/E2E — Reserva360

## Alcance

Los cinco journeys se ejecutan en Chromium contra los tres servicios reales: Gateway/UI, Booking API e Inventory API. No se interceptan ni simulan las llamadas de negocio.

Playwright reinicia Inventory, Booking y Gateway antes de cada prueba. Los procesos usan puertos aislados 4501, 4502 y 4500, respectivamente, y se cierran después de cada caso. Esta estrategia restaura el estado inicial en memoria y evita compartir reservas entre pruebas.

## Escenarios ejecutados

| ID | Journey | Aserciones principales | Resultado |
|---|---|---|---|
| UI-01 | Abrir la pantalla y consultar habitaciones | Estado operativo; R101/R102 disponibles; R103 no disponible | PASS |
| UI-02 | Revisar selección de habitación | R101 y R102 seleccionables; R103 no aparece en opciones | PASS |
| UI-03 | Crear reserva válida | Confirmación visible, huésped y reserva CONFIRMED en el listado | PASS |
| UI-04 | Enviar formulario incompleto | Validación nativa del campo requerido visible y sin reserva registrada | PASS |
| UI-05 | Reservar R102 y comprobar actualización | Confirmación, habitación no disponible, opción removida y reserva listada | PASS |

## Herramientas y configuración

- `@playwright/test` 1.58.2.
- Chromium; ejecución secuencial con un worker.
- Page Object Model sencillo en `tests/ui/pages/reservation.page.js`.
- Locators por label, role y texto; sin XPath ni esperas fijas.
- Reporter HTML y JSON.
- Capturas sólo ante fallo y tracing `retain-on-failure`.
- Servicios iniciados directamente por Node en puertos separados; cada caso reinicia el estado.

En Windows, si Google Chrome está instalado en la ruta estándar, la configuración usa el canal Chrome del motor Chromium. En otros ambientes, incluyendo GitHub Actions Ubuntu, se utiliza el Chromium gestionado por Playwright.

## Resultados observados

- Comando: `npm.cmd run test:ui`
- Resultado: 5 passed, 0 failed.
- Workers observados: 1.
- Reporte HTML: `html-report/index.html`.
- Reporte JSON: `results.json`.
- No se generaron capturas ni traces porque no hubo pruebas fallidas.
- No quedaron procesos de servicios UI ejecutándose al finalizar.

## Ejecución reproducible

Windows:

```cmd
npm.cmd ci
npx.cmd playwright install chromium
npm.cmd run test:ui
```

GitHub Actions sobre Ubuntu:

```bash
npm ci
npx playwright install --with-deps chromium
npm run test:ui
```

El intento local de descarga del Chromium gestionado por Playwright falló por errores TLS intermitentes del CDN. Se usó el Chrome instalado en Windows y se comprobó la suite completa en ese navegador Chromium. La ejecución Ubuntu no se realizó en esta fase.

## Regresiones posteriores

Después de la suite UI también se ejecutaron:

- Integración: 6/6 PASS.
- Contratos consumer: 5/5 PASS.
- Contratos provider: 7/7 interacciones PASS.

El provider verifier continúa mostrando `DEP0060` en una dependencia interna; no altera el resultado.
